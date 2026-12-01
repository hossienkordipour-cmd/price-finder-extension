const form = document.getElementById('contact-form');
const message = document.getElementById('message');
const status = document.getElementById('contact-status');
const emailLink = document.getElementById('support-email');
const destination = emailLink.getAttribute('href');
form.querySelector('button[type="submit"]').disabled = false;

message.addEventListener('input', () => message.setCustomValidity(''));

form.addEventListener('submit', event => {
  event.preventDefault();
  const body = message.value.trim();
  if (!body) {
    message.setCustomValidity('پیامت رو بنویس.');
    message.reportValidity();
    return;
  }
  const topic = new FormData(form).get('topic');
  const subject = encodeURIComponent('پیکو — ' + topic);
  const draft = destination + '?subject=' + subject + '&body=' + encodeURIComponent(body);
  emailLink.href = draft;
  status.textContent = 'اگر پیش‌نویس باز نشد، روی ایمیل پشتیبانی بزن.';
  emailLink.click();
});
