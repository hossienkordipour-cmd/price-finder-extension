import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import puppeteer from 'puppeteer-core'
import { setup, extract, cards, processSource } from './feed.mjs'
const config = {stores:['دیجی‌کالا','خانومی']}
const html = '<div class="tgme_widget_message_text">۲۰ درصد تخفیف دیجی کالا<br>کد تخفیف: <code>Off20</code><br>حداقل خرید ۵۰۰ هزار تومان</div>'
const browser = await puppeteer.launch({channel:'chrome',headless:true})
let row
try {
  const page = await browser.newPage()
  row = (await page.evaluate(cards,html,'.tgme_widget_message_text'))[0].text
} finally { await browser.close() }
const offer = extract(row,config.stores)
const linked = extract({text:'کد تخفیف 300 هزار تومانی اسنپ شاپ\nسقف تخفیف 300 هزار تومان\nمخصوص همه کاربران',link:'https://storecode.ir/sample'},['اسنپ شاپ'])
assert.equal(linked,undefined)
import {payload,install,hashtag,layout} from './message.mjs'
const reference=layout('#فیدیبو','کد تخفیف 70 درصدی خرید کتاب از فیدیبو','NC70','حداقل خرید 300 هزار تومان، سقف تخفیف 500 هزار تومان، مخصوص اولین خرید',['برای کتاب‌های صوتی و الکترونیکی'])
assert.equal(reference,'#فیدیبو\n\n🔹 ۷۰٪ تخفیف خرید کتاب از فیدیبو\n\n📤 حداقل خرید: ۳۰۰ هزار تومان\n📥 سقف تخفیف: ۵۰۰ هزار تومان\n📌 مخصوص: خرید اول\n🏷 کد تخفیف: NC70\n\n📎 نکته:\n> • برای کتاب‌های صوتی و الکترونیکی\n> • قبل از پرداخت، مبلغ نهایی رو چک کن.\n\n@PiqoApp')
assert.equal(hashtag('digipay'),'#دیجی_پی')
assert.equal(hashtag('دیجی‌کالا'),'#دیجی_کالا')
const result=payload('@PiqoApp',offer.post)
assert.ok(result.text.startsWith('#دیجی_کالا\n\n<b>'))
assert.match(result.text,/<code>Off20<\/code>/)
assert.match(result.text,/📤 حداقل خرید: ۵۰۰ هزار تومان/)
assert.match(result.text,/<blockquote>• .+<\/blockquote>/)
assert.equal(result.reply_markup.inline_keyboard[0][0].url,install)
assert.throws(()=>payload('@PiqoApp','no code'))
assert.throws(()=>payload('@PiqoApp',reference+'\nطبق اعلام آفچ'),/source/)
assert.throws(()=>payload('@PiqoApp',reference+'\n@StoreCode'),/source/)
assert.ok(payload('@PiqoApp',reference.replace('NC70','offchg25')).text.includes('<code>offchg25</code>'))
assert.equal(offer.code,'Off20')
assert.match(offer.post,/حداقل خرید/)
for (const suffix of ['منقضی','خانومی','کد: test123']) assert.equal(extract(row+'\n'+suffix,config.stores),undefined)
const db = new DatabaseSync(':memory:')
setup(db)
for(const rows of [[row],[row,row.replace('Off20','NEW30')]]) {
  for(const url of ['a','b']) processSource(db,{url},rows,config,true)
}
assert.deepEqual(db.prepare('select status from offers order by rowid').all().map(r=>r.status),['old','queued'])
console.log('OK')
