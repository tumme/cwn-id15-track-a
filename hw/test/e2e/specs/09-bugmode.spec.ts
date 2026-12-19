import { test } from '../lib/tc';
import { items, waitAllFinal } from '../lib/api';
import { photo, series } from '../lib/data';
import { setBugMode, webEnv } from '../lib/docker';
import { evidencePage, uiSubmit, waitRowFinal } from '../lib/ui';

/**
 * FR-14: BUG_MODE switches three boundary mutations chosen in phase A (TEST-PLAN names them:
 * R3 on the 50 % line, R4 at P = 16, G3 urgent batch of 5). Mode 0 must be right, mode 1 must be wrong
 * on all three, and no page may hint at the bug mode. The web is recreated twice and put back to the
 * mode it had before this TC.
 */
test('TC-FR14-01 BUG_MODE 0 vs 1 on R3 50 %, R4 P=16, urgent 5; no hint on the page', async ({ tc }) => {
  test.setTimeout(400_000);
  const { page } = tc;
  const original = (webEnv('BUG_MODE') || '0') as '0' | '1';
  tc.note('bug_mode_before', original);
  const seen: Record<string, string[]> = {};
  try {
    for (const mode of ['0', '1'] as const) {
      await tc.step(`recreate web with BUG_MODE=${mode}`);
      await setBugMode(mode);
      await tc.reset();
      await tc.loginAs('staff1', '/submit');
      const r3 = `p4_nh0_nm0_nv2_fr14m${mode}.jpg`;
      const r4 = `p16_nh0_nm0_nv0_fr14m${mode}.jpg`;
      await uiSubmit(tc, [photo(r3), photo(r4)]);
      const s3 = await waitRowFinal(tc, r3);
      const s4 = await waitRowFinal(tc, r4);
      await tc.goto('/submit');
      const g3 = await uiSubmit(tc, series('p3_nh0_nm0_nv0', `fr14u${mode}_`, 5), true);
      // page text without the test HUD overlay (the HUD itself names the mode)
      const pageText = () => page.evaluate(() => {
        const c = document.body.cloneNode(true) as HTMLElement;
        c.querySelector('#sg-hud')?.remove();
        return (c.textContent ?? '').toLowerCase();
      });
      const text = await pageText();
      await tc.goto('/results');
      const text2 = await pageText();
      seen[mode] = [s3, s4, g3 ? 'urgent 5 rejected' : 'urgent 5 accepted'];
      await tc.eq(`BUG_MODE=${mode}: no "bug" text on /submit or /results`, /bug/.test(text) || /bug/.test(text2), false);
      if (mode === '0') {
        await tc.eq('mode 0: R3 50 % -> WARN', s3, 'WARN');
        await tc.eq('mode 0: R4 P=16 -> INVALID', s4, 'INVALID');
        await tc.eq('mode 0: urgent 5 accepted', g3, '');
      } else {
        await tc.truthy('mode 1: R3 50 % no longer WARN', s3 !== 'WARN', s3);
        await tc.truthy('mode 1: R4 P=16 no longer INVALID', s4 !== 'INVALID', s4);
        await tc.truthy('mode 1: urgent 5 rejected', g3 !== '', g3 || 'accepted');
      }
      await waitAllFinal(await tc.api('staff1'), (await items(await tc.api('staff1'))).length);
    }
    await evidencePage(tc, 'TC-FR14-01 · same inputs, two modes', [
      ['inputs', 'p4_nh0_nm0_nv2 (50 % line) · p16_nh0_nm0_nv0 (P = 16) · urgent batch of 5'],
      ['BUG_MODE=0', seen['0'].join(' · ')],
      ['BUG_MODE=1', seen['1'].join(' · ')],
    ]);
  } finally {
    await tc.step(`restore BUG_MODE=${original}`);
    await setBugMode(original);
  }

});
