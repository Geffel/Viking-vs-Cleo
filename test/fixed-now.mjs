const fixedNow = Number(process.env.VVC_TEST_NOW);

if (Number.isFinite(fixedNow)) Date.now = () => fixedNow;
