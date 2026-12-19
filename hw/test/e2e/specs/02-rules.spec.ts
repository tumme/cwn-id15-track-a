import { test } from '../lib/tc';
import { photo, photoLabels, answerFor } from '../lib/data';
import { row, uiSubmit, waitRowFinal, attrs } from '../lib/ui';

/**
 * R1–R4 boundaries (PROBLEM §9 minimum 18 cases) + G7 priority + mock fallback.
 * Each case: reset → staff1 uploads ONE real dataset photo through /submit → /results row reaches a
 * final status → data-status must equal the expected status. The photo's own labels equal the counts
 * in the file name (checked first), so the mock answer and the picture agree.
 */
const CASES: Array<[string, string, string, string]> = [
  ['TC-R1-1', 'R1 NH=0 (below line) -> OK', 'p5_nh0_nm0_nv0_r1a.jpg', 'OK'],
  ['TC-R1-2', 'R1 NH=1 (on line) -> ALERT', 'p5_nh1_nm0_nv0_r1b.jpg', 'ALERT'],
  ['TC-R1-3', 'R1 NH=2 (above line) -> ALERT', 'p5_nh2_nm0_nv0_r1c.jpg', 'ALERT'],
  ['TC-R2-1', 'R2 NM=0 -> OK', 'p5_nh0_nm0_nv0_r2a.jpg', 'OK'],
  ['TC-R2-2', 'R2 NM=1 -> WARN', 'p5_nh0_nm1_nv0_r2b.jpg', 'WARN'],
  ['TC-R2-3', 'R2 NM=2 -> ALERT', 'p5_nh0_nm2_nv0_r2c.jpg', 'ALERT'],
  ['TC-R2-4', 'R2 NM=3 -> ALERT', 'p5_nh0_nm3_nv0_r2d.jpg', 'ALERT'],
  ['TC-R3-1', 'R3 P=4 NV=1 (25%) -> WARN', 'p4_nh0_nm0_nv1_r3a.jpg', 'WARN'],
  ['TC-R3-2', 'R3 P=4 NV=2 (50%, on line) -> WARN', 'p4_nh0_nm0_nv2_r3b.jpg', 'WARN'],
  ['TC-R3-3', 'R3 P=4 NV=3 (75%) -> ALERT', 'p4_nh0_nm0_nv3_r3c.jpg', 'ALERT'],
  ['TC-R4-1', 'R4 P=0 -> INVALID', 'p0_nh0_nm0_nv0_r4a.jpg', 'INVALID'],
  ['TC-R4-2', 'R4 P=1 -> OK', 'p1_nh0_nm0_nv0_r4b.jpg', 'OK'],
  ['TC-R4-3', 'R4 P=2 -> OK', 'p2_nh0_nm0_nv0_r4c.jpg', 'OK'],
  ['TC-R4-4', 'R4 P=15 -> OK', 'p15_nh0_nm0_nv0_r4d.jpg', 'OK'],
  ['TC-R4-5', 'R4 P=16 (upper line) -> INVALID', 'p16_nh0_nm0_nv0_r4e.jpg', 'INVALID'],
  ['TC-R4-6', 'R4 P=17 -> INVALID', 'p17_nh0_nm0_nv0_r4f.jpg', 'INVALID'],
  ['TC-PRI-1', 'G7 R4 INVALID beats R1 ALERT', 'p16_nh1_nm0_nv0_pri1.jpg', 'INVALID'],
  ['TC-MOCK-1', 'name outside pattern -> default p3 -> OK', 'gate.jpg', 'OK'],
];

for (const [id, title, file, expected] of CASES) {
  test(`${id} ${title}`, async ({ tc }) => {
    const labels = photoLabels(file);
    const ans = answerFor(file);
    tc.note('upload', file);
    tc.note('photo_labels', labels);
    await tc.reset();
    await tc.loginAs('staff1', '/submit');
    await tc.eq(`photo labels = name (P${ans.P} NH${ans.NH} NM${ans.NM} NV${ans.NV})`,
      [labels.P, labels.NH, labels.NM, labels.NV], [ans.P, ans.NH, ans.NM, ans.NV]);
    const err = await uiSubmit(tc, [photo(file)]);
    await tc.eq('batch accepted', err, '');
    const status = await waitRowFinal(tc, file);
    const a = await attrs(row(tc.page, file), ['data-status', 'data-attempts', 'data-unit', 'data-urgent']);
    tc.note('row', a);
    await tc.eq(`${file} data-status`, status, expected);
    await tc.eq('data-attempts', a['data-attempts'], '1');
  });
}

/** G7 combinations from TEST-PLAN: several rules hit at once; one batch, every row checked. */
const COMBOS: Array<[string, string, Array<[string, string]>]> = [
  ['TC-G7-02', 'G7 R2 WARN + R3 ALERT -> ALERT; R2 WARN + R3 WARN -> WARN', [
    ['p5_nh0_nm1_nv3_pri2.jpg', 'ALERT'],
    ['p4_nh0_nm1_nv1_pri3.jpg', 'WARN'],
  ]],
  ['TC-G7-03', 'G7 R4 + R1 + R2 + R3 -> INVALID; R1 + R2 -> ALERT', [
    ['p17_nh3_nm2_nv9_pri4.jpg', 'INVALID'],
    ['p5_nh1_nm1_nv0_pri5.jpg', 'ALERT'],
  ]],
];

for (const [id, title, list] of COMBOS) {
  test(`${id} ${title}`, async ({ tc }) => {
    await tc.reset();
    await tc.loginAs('staff1', '/submit');
    for (const [file] of list) {
      const l = photoLabels(file);
      const a = answerFor(file);
      await tc.eq(`labels ${file.split('_pri')[0]}`, [l.P, l.NH, l.NM, l.NV], [a.P, a.NH, a.NM, a.NV]);
    }
    const err = await uiSubmit(tc, list.map(([f]) => photo(f)));
    await tc.eq('batch accepted', err, '');
    for (const [file, expected] of list) {
      const status = await waitRowFinal(tc, file);
      await tc.eq(`${file} -> ${expected}`, status, expected);
      await tc.page.waitForTimeout(700);
    }
  });
}
