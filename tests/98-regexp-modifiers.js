// Round 98: RegExp modifier groups (?ims-ims:...) ES2025.
function t(code) {
  try { console.log(eval(code)); }
  catch (e) { console.log(e.name + ": " +
    e.message.replace(/ at line \d+$/, "")); }
}
t("/(?i:a)b/.test('Ab')");
t("/(?i:a)b/.test('AB')");
t("/a(?i:b)c/.test('aBc')");
t("/a(?i:b)c/.test('aBC')");
t("/(?i:a(?-i:b)c)d/.test('AbCd')");
t("/(?i:a(?-i:b)c)d/.test('ABCd')");
t("/(?i:a)/i.test('A')");
t("/(?-i:a)/i.test('A')");
t("/(?-i:a)/i.test('a')");
t("/(?i:[a-z])/.test('Q')");
t("/(?-i:[a-z])/i.test('Q')");
t("/(?i:[^a])/.test('A')");
t("/(?s:a.b)/.test('a\\nb')");
t("/a.b/.test('a\\nb')");
t("/(?-s:a.b)/s.test('a\\nb')");
t("/(?m:^b)/.test('a\\nb')");
t("/(?-m:^b)/m.test('a\\nb')");
t("/(?m:b$)/.test('b\\na')");
t("/(?-m:b$)/m.test('b\\na')");
t("/(?ims:a.b$)/.test('A\\nB')");
t("/(?i:a)+/.exec('aAa')[0]");
t("/(?i:a)*?b/.exec('AAb')[0]");
t("/(?i:(a))\\1/.test('aA')");
t("/(?-i:(a))\\1/i.test('aA')");
t("/(?i:\\x61)/.test('A')");
t("/x(?i:y)z|w/.test('xYz')");
t("new RegExp('(?i:a)').flags");
t("new RegExp('(?i:a)', 'g').ignoreCase");
t("/(?i:a)/.source");
t("/(?ii:a)/");
t("/(?i-i:a)/");
t("/(?g:a)/");
t("/(?-:a)/");
t("/(?i-:a)/.test('A')");
t("/(?-i-:a)/");
t("/(?i)/");
t("/(?x:a)/");
t("/(?i:a/.test('a')");
t("/(?i:a|b)c/.test('Bc')");
t("/(?i:a|b)c/.test('BC')");
t("/^(?i:a)/.test('A')");
t("/^(?m:b)/.test('a\\nb')");
t("/(?i:hello) world/.test('HELLO world')");
t("/(?i:hello) world/.test('HELLO WORLD')");
t("/[a-z]+/i.test('ABC')");
t("/(?i:[k])/.test('K')");
t("/(?i:\\w)/.test('a')");
t("/(?s:.)/.test('\\n')");
t("/(?i:a{2,3})/.exec('AAA')[0]");
t("/(?i:a{2,3}?)/.exec('AAA')[0]");
