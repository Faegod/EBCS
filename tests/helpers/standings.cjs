'use strict'
const assert=require('node:assert/strict')

async function checkStandings(page) {
  const area=page.locator('#standingsScroll')
  assert.deepEqual((await area.locator('thead th').allTextContents()).slice(2,10),
    ['Pts','J','V','E','D','RP','RC','SR'])
  const width=page.viewportSize().width
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
  assert.equal(await area.evaluate(el=>el.scrollWidth>el.clientWidth),width<=390)
  if (width<=390) {
    await area.press('ArrowRight')
    await page.waitForFunction(()=>document.getElementById('standingsScroll').scrollLeft>0)
    const visible=await area.evaluate(el=>{
      el.scrollLeft=el.scrollWidth
      const {left,right}=el.getBoundingClientRect()
      const cells=el.querySelector('tbody tr').cells
      const team=cells[1].getBoundingClientRect()
      return team.left>=left-1 && team.right<=cells[7].getBoundingClientRect().left+1 &&
        cells[9].getBoundingClientRect().right<=right+1
    })
    assert.ok(visible,'Equipe e RP, RC, SR precisam estar visíveis no fim da rolagem')
    await area.evaluate(el=>{el.scrollLeft=0})
  }
}

async function checkRounds(page,score) {
  const rows=await page.locator('#standingsScroll tbody tr').evaluateAll(rows=>rows.map(({cells})=>({
    values:[7,8,9].map(i=>cells[i].textContent),
    color:getComputedStyle(cells[9]).color.match(/\d+/g).map(Number),
    neutral:getComputedStyle(cells[8]).color===getComputedStyle(cells[9]).color
  })))
  const [a,b]=score
  assert.deepEqual(rows[0].values,[String(a),String(b),'+'+(a-b)])
  assert.deepEqual(rows.at(-1).values,[String(b),String(a),String(b-a)])
  const [r,g,blue]=rows[0].color
  const [red,green,b2]=rows.at(-1).color
  assert.ok(g>r && g>blue && red>green && red>b2)
  assert.ok(rows.slice(1,-1).every(row=>row.neutral && row.values.join('')==='000'))
}
module.exports={checkStandings,checkRounds}
