import { test } from '../lib/tc';
import { items, waitAllFinal } from '../lib/api';
import { fakeJpeg, jpegNamed, MAX_BYTES, paddedJpeg, photo, realGif, series } from '../lib/data';
import { sql } from '../lib/docker';
import { row, uiSubmit, waitRowFinal } from '../lib/ui';

const rowCount = () => Number(sql('SELECT count(*) FROM items')[0][0]);
const blobCount = () => Number(sql('SELECT count(*) FROM item_blobs')[0][0]);

test('TC-G1-01 normal batch of 0, 1, 2 photos', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  await tc.loginAs('staff1', '/submit');
  await tc.step('press send with no file selected (0 photos)');
  await page.getByTestId('submit-send').click();
  const err = page.getByTestId('submit-error');
  await err.waitFor({ state: 'visible' });
  await page.waitForTimeout(600);
  await tc.truthy('0 photos -> submit-error', await err.isVisible(), (await err.textContent())?.trim());
  await tc.eq('rows after 0-photo batch', rowCount(), 0);
  await tc.eq('1 photo accepted', await uiSubmit(tc, [photo('p3_nh0_nm0_nv0_g1a01.jpg')]), '');
  await tc.eq('rows after 1', rowCount(), 1);
  await tc.eq('2 photos accepted', await uiSubmit(tc, series('p3_nh0_nm0_nv0', 'g1b', 2)), '');
  await tc.eq('rows after 2', rowCount(), 3);
  await waitRowFinal(tc, 'p3_nh0_nm0_nv0_g1b02.jpg');
  await tc.eq('result-row count on /results', await page.locator('[data-testid="result-row"]').count(), 3);
});

test('TC-G1-02 normal batch of 29, 30, 31 photos (30 final within 60 s)', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  await tc.loginAs('staff1', '/submit');
  await tc.eq('29 photos accepted', await uiSubmit(tc, series('p3_nh0_nm0_nv0', 'g1c', 29)), '');
  const s1 = await tc.api('staff1');
  await waitAllFinal(s1, 29);
  await tc.eq('rows after 29', rowCount(), 29);
  const t0 = Date.now();
  await tc.eq('30 photos accepted', await uiSubmit(tc, series('p3_nh0_nm0_nv0', 'g1d', 30)), '');
  await tc.goto('/results');
  await tc.step('wait until all 30 of the second batch are final');
  await waitAllFinal(s1, 59, 90_000);
  const secs = (Date.now() - t0) / 1000;
  tc.note('batch30_final_seconds', secs);
  await tc.truthy('30 photos final within 60 s (NFR-04)', secs <= 60, `${secs.toFixed(1)} s`);
  await tc.eq('rows after 30', rowCount(), 59);
  const err = await uiSubmit(tc, series('p3_nh0_nm0_nv0', 'g1e', 31));
  await tc.truthy('31 photos -> submit-error', err.length > 0, err);
  await tc.eq('rows after rejected 31 (atomic)', rowCount(), 59);
  await tc.goto('/results');
  await page.waitForTimeout(800);
  await tc.eq('result-row count', await page.locator('[data-testid="result-row"]').count(), 59);
});

test('TC-G2-01 size boundary 5,242,879 / 5,242,880 / 5,242,881 bytes', async ({ tc }) => {
  await tc.reset();
  await tc.loginAs('staff1', '/submit');
  const minus = paddedJpeg('p3_nh0_nm0_nv0_5mb_minus1.jpg', MAX_BYTES - 1);
  const exact = paddedJpeg('p3_nh0_nm0_nv0_5mb_exact.jpg', MAX_BYTES);
  const plus = paddedJpeg('p3_nh0_nm0_nv0_5mb_plus1.jpg', MAX_BYTES + 1);
  tc.note('sizes', [minus.buffer.length, exact.buffer.length, plus.buffer.length]);
  await tc.eq('5,242,879 bytes accepted', await uiSubmit(tc, [minus]), '');
  await tc.eq('5,242,880 bytes accepted', await uiSubmit(tc, [exact]), '');
  const err = await uiSubmit(tc, [photo('p3_nh0_nm0_nv0_ok.jpg'), plus]);
  await tc.truthy('batch with 5,242,881 bytes -> submit-error', err.length > 0, err);
  await tc.eq('rows (2 accepted, rejected batch adds 0)', rowCount(), 2);
  await tc.eq('blobs stored', blobCount(), 2);
  await tc.eq('stored sizes', sql('SELECT size_bytes FROM item_blobs ORDER BY size_bytes').map((r) => Number(r[0])), [MAX_BYTES - 1, MAX_BYTES]);
  await tc.eq('5MB-1 final status', await waitRowFinal(tc, minus.name), 'OK');
});

test('TC-G2-02 real PNG and real JPEG are accepted', async ({ tc }) => {
  await tc.reset();
  await tc.loginAs('staff1', '/submit');
  const png = photo('p3_nh0_nm0_nv0_png.png');
  const jpg = photo('p3_nh0_nm0_nv0_jpg.jpg');
  await tc.eq('PNG magic bytes', png.buffer.subarray(0, 4).toString('hex'), '89504e47');
  await tc.eq('JPEG magic bytes', jpg.buffer.subarray(0, 3).toString('hex'), 'ffd8ff');
  await tc.eq('PNG + JPG batch accepted', await uiSubmit(tc, [png, jpg]), '');
  await tc.eq('PNG final', await waitRowFinal(tc, png.name), 'OK');
  await tc.eq('JPG final', await waitRowFinal(tc, jpg.name), 'OK');
  await tc.eq('stored mime types', sql('SELECT mime FROM item_blobs ORDER BY mime').map((r) => r[0]), ['image/jpeg', 'image/png']);
});

test('TC-G2-03 bad member rejects the whole batch (text .jpg, JPEG bytes .gif, real GIF)', async ({ tc }) => {
  await tc.reset();
  await tc.loginAs('staff1', '/submit');
  const cases: Array<[string, ReturnType<typeof photo>[]]> = [
    ['valid JPG + text bytes named .jpg (magic check)', [photo('p3_nh0_nm0_nv0_ok2.jpg'), fakeJpeg('p3_nh0_nm0_nv0_fake.jpg')]],
    ['valid JPG + JPEG bytes named .gif (extension check)', [photo('p3_nh0_nm0_nv0_ok4.jpg'), jpegNamed('p3_nh0_nm0_nv0_jpegbytes.gif')]],
    ['valid JPG + real GIF', [photo('p3_nh0_nm0_nv0_ok3.jpg'), realGif('p3_nh0_nm0_nv0_anim.gif')]],
  ];
  for (const [label, files] of cases) {
    const err = await uiSubmit(tc, files);
    await tc.truthy(`${label} -> submit-error`, err.length > 0, err);
    await tc.eq(`rows after: ${label.split(' (')[0]}`, rowCount(), 0);
  }
  await tc.eq('blobs left behind', blobCount(), 0);
  await tc.eq('batches left behind', Number(sql('SELECT count(*) FROM batches')[0][0]), 0);
  await tc.goto('/results');
  await tc.eq('result-row count', await tc.page.locator('[data-testid="result-row"]').count(), 0);
});

test('TC-G3-01 urgent batch of 4, 5, 6 photos', async ({ tc }) => {
  const { page } = tc;
  await tc.reset();
  await tc.loginAs('staff1', '/submit');
  await tc.eq('urgent 4 accepted', await uiSubmit(tc, series('p3_nh0_nm0_nv0', 'g3a', 4), true), '');
  await tc.eq('urgent 5 accepted', await uiSubmit(tc, series('p3_nh0_nm0_nv0', 'g3b', 5), true), '');
  const err = await uiSubmit(tc, series('p3_nh0_nm0_nv0', 'g3c', 6), true);
  await tc.truthy('urgent 6 -> submit-error', err.length > 0, err);
  await tc.eq('rows (4 + 5, rejected 6 adds 0)', rowCount(), 9);
  await waitRowFinal(tc, 'p3_nh0_nm0_nv0_g3b05.jpg');
  const urgentFlags = await page.locator('[data-testid="result-row"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-urgent')));
  await tc.eq('data-urgent of all 9 rows', urgentFlags, Array(9).fill('true'));
  await tc.eq('no g3c row', await row(page, 'p3_nh0_nm0_nv0_g3c01.jpg').count(), 0);
  const s1 = await tc.api('staff1');
  await tc.eq('API urgent flags', (await items(s1)).every((i) => i.urgent), true);
});
