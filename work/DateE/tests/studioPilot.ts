import {expect,type Page} from '@playwright/test'
import {issue} from '../infra/pass.mjs'

export async function joinForStudio(page:Page){
  await page.goto('/#join')
  await page.getByRole('tab',{name:'Pilot pass'}).click()
  await page.getByLabel('Adult pilot pass').fill(await issue('test'))
  await page.getByLabel('I am 18 or older.').check()
  await page.getByRole('button',{name:'Join the pilot'}).click()
  await expect(page.getByLabel('Your invitation ID')).toBeVisible()
}
