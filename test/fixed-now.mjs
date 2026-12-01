const fixedNow = Number(process.env.VVC_TEST_NOW);

if (Number.isFinite(fixedNow)) {
  const actualNow = Date.now.bind(Date);
  const startedAt = actualNow();
  Date.now = process.env.VVC_TEST_NOW_ADVANCES === '1'
    ? () => fixedNow + actualNow() - startedAt
    : () => fixedNow;
}
