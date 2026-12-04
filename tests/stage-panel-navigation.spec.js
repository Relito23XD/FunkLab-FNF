import {test,expect} from '@playwright/test';
import {stageTool} from './project-helpers.js';

for(const width of [1024,1366,1440])test(`Stages main panels are centered and options stay inside their panel at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:900});await page.goto('/');
  await page.locator('[data-workspace-tab=stages]').click();await expect(page.locator('.editor-entry')).toHaveCount(0,{timeout:30000});
  const h=page.locator('funk-editor[data-editor=stages]');
  await expect(h.getByLabel('Panel de Stages')).toHaveCount(0);
  const nav=h.locator('.studio-stage-navigation');
  const rect=await nav.boundingBox(),header=await h.locator('.studio-stage-project').boundingBox();
  expect(Math.abs(rect.x+rect.width/2-header.x-header.width/2)).toBeLessThan(2);
  await stageTool(h,'rain');
  await expect(nav.getByRole('button',{name:'Efectos',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(h.locator('.studio-panel-options [data-stage-tool]')).toHaveCount(2);
  await expect(h.locator('[data-stage-tool=rain]')).toHaveAttribute('aria-pressed','true');
  await expect(h.locator('[data-stage-tool=import]')).toHaveCount(0);
  await expect(h.getByRole('button',{name:'Lluvia del escenario',exact:true})).toBeVisible();
  await stageTool(h,'import');
  await expect(nav.getByRole('button',{name:'Exportar',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(h.locator('.studio-panel-options [data-stage-tool]')).toHaveCount(5);
  await expect(h.locator('[data-stage-tool=rain]')).toHaveCount(0);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight)).toBe(true);
});

test('Android offers only main panels and keeps their options local',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/');
  await page.locator('[data-workspace-tab=stages]').click();await expect(page.locator('.editor-entry')).toHaveCount(0,{timeout:30000});
  const h=page.locator('funk-editor[data-editor=stages]');
  await expect(h.getByLabel('Panel de Stages').locator('option[value=rain]')).toHaveCount(0);
  await stageTool(h,'performance');
  await expect(h.getByLabel('Panel de Stages')).toHaveValue('preview');
  await expect(h.locator('[data-stage-tool=performance]')).toHaveAttribute('aria-pressed','true');
  await expect(h.getByRole('button',{name:'Optimización de la web',exact:true})).toBeVisible();
});
