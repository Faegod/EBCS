'use strict'
module.exports = async function login(page, url) {
  await page.goto(url+'login.html')
  await page.fill('#usuario','admin')
  await page.fill('#senha','admin')
  await page.keyboard.press('Enter')
  await page.waitForURL('**/painel.html')
}
