export const SURVEY_KEY = 'piqoSurveyV2';
export const SURVEY_SCHEDULE_KEY = 'piqoSurveySchedule';
const DISPLAY_COOLDOWN = 7 * 24 * 60 * 60 * 1000;

export function createSurvey({ storage, version, endpoint, fetcher = fetch, now = Date.now, random = Math.random, id = () => crypto.randomUUID() }) {
  let serial = Promise.resolve();
  const locked = task => {
    const result = serial.catch(() => {}).then(task);
    serial = result;
    return result;
  };
  const read = async () => (await storage.get(SURVEY_KEY))[SURVEY_KEY] || {};
  const put = (records, searchId, record) => Object.fromEntries(
    [...Object.entries(records).filter(([key]) => key !== searchId), [searchId, record]].slice(-200),
  );
  const readSchedule = async () => (await storage.get(SURVEY_SCHEDULE_KEY))[SURVEY_SCHEDULE_KEY] ||
    { searches: 0, eligible: 0, displayed: 0, votes: 0, dismissed: 0, decisions: {} };
  const save = async (records, searchId, record, metric) => {
    const values = { [SURVEY_KEY]: put(records, searchId, record) };
    if (metric && records[searchId]?.scheduled) {
      const schedule = await readSchedule();
      values[SURVEY_SCHEDULE_KEY] = { ...schedule, [metric]: schedule[metric] + 1 };
    }
    await storage.set(values);
  };
  const submitting = new Map();

  return {
    schedule(searchId, eligible = false) {
      return locked(async () => {
        if (!searchId) return null;
        const schedule = await readSchedule();
        const previous = Object.hasOwn(schedule.decisions, searchId) ? schedule.decisions[searchId] : null;
        if (!previous) schedule.searches += 1;
        const decision = previous || { decided: schedule.searches <= 2 };
        const values = { [SURVEY_SCHEDULE_KEY]: schedule };
        let invitation = null;
        if (!decision.decided && eligible) {
          decision.decided = true;
          schedule.eligible += 1;
          const timestamp = now();
          if ((schedule.lastShown == null || timestamp - schedule.lastShown >= DISPLAY_COOLDOWN) && random() < 0.25) {
            const records = await read();
            if (!Object.hasOwn(records, searchId)) {
              const surveyId = id();
              schedule.lastShown = timestamp;
              schedule.displayed += 1;
              values[SURVEY_KEY] = put(records, searchId, { id: surveyId, scheduled: true });
              invitation = { survey_id: surveyId };
            }
          }
        } else if (previous) return null;
        schedule.decisions = put(schedule.decisions, searchId, decision);
        await storage.set(values);
        return invitation;
      });
    },
    claim(searchId) {
      return locked(async () => {
        if (!searchId) return null;
        const records = await read();
        const record = Object.hasOwn(records, searchId) ? records[searchId] : null;
        if (record?.closed) return null;
        if (record) return { survey_id: record.id, pending: record.response };
        const surveyId = id();
        await save(records, searchId, { id: surveyId });
        return { survey_id: surveyId };
      });
    },
    dismiss(searchId, surveyId) {
      return locked(async () => {
        const records = await read();
        if (records[searchId]?.id === surveyId && !records[searchId].closed) {
          await save(records, searchId, { id: surveyId, closed: true }, 'dismissed');
        }
      });
    },
    submit(searchId, payload) {
      if (!['yes', 'no'].includes(payload.answer) || typeof payload.reason !== 'string' || payload.reason.length > 1000) {
        return Promise.resolve({ success: false });
      }
      if (submitting.has(payload.survey_id)) return submitting.get(payload.survey_id);
      const request = (async () => {
        try {
          const response = await locked(async () => {
            const records = await read();
            const record = records[searchId];
            if (!record?.id || record.id !== payload.survey_id || record.closed) return null;
            if (record.response) return record.response;
            const data = { schema_version: 1, survey_id: record.id, answer: payload.answer,
              reason: payload.reason.trim(), extension_version: version, occurred_at: new Date(now()).toISOString() };
            await save(records, searchId, { ...record, response: data });
            return data;
          });
          if (!response) return { success: false };
          const result = await fetcher(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(response), credentials: 'omit', signal: AbortSignal.timeout(8000) });
          if (!result.ok || (await result.json()).survey_id !== response.survey_id) return { success: false };
          await locked(async () => {
            const records = await read();
            if (records[searchId]?.id === response.survey_id && !records[searchId].closed) {
              await save(records, searchId, { id: response.survey_id, closed: true }, 'votes');
            }
          });
          return { success: true };
        } catch {
          return { success: false };
        }
      })().finally(() => submitting.delete(payload.survey_id));
      submitting.set(payload.survey_id, request);
      return request;
    },
  };
}
