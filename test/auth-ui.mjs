import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
const main = await readFile(new URL('../public/js/main.js', import.meta.url), 'utf8');
const style = await readFile(new URL('../public/css/style.css', import.meta.url), 'utf8');

assert.doesNotMatch(html, /id="intro"|id="intro-form"|id="intro-name"/,
  'the retired Enter name screen is absent');
assert.match(html, /id="migration-register-name"/,
  'registration has one player-name field');
assert.match(html, /id="migration-forgot-password"/,
  'sign-in exposes password recovery');
assert.match(html, /id="migration-password-reset"[\s\S]*id="migration-reset-code"[\s\S]*id="migration-reset-password-confirm"/,
  'password recovery collects a recovery code and confirms the new password');
const newPasswordInputs = [...html.matchAll(/<input[^>]*type="password"[^>]*autocomplete="new-password"[^>]*>/g)]
  .map(([input]) => input);
assert.ok(newPasswordInputs.length > 0 && newPasswordInputs.every((input) => /minlength="4"/.test(input)),
  'every new-password form accepts the four-character minimum');
assert.doesNotMatch(html, /migration-register-display-name|migration-register-username/,
  'registration does not split login and fighter names');
assert.match(html, /id="migration-username"[^>]*readonly/,
  'the legacy player name starts locked');
assert.match(html, /id="migration-create-new"[^>]*>Create new account</,
  'a pending legacy profile can choose to create a new account');
assert.match(html, /id="migration-create-confirm"[^>]*hidden[\s\S]*Are you sure\? Doing this will lock your old account\.[\s\S]*id="migration-create-confirm-button"/,
  'creating a new account from migration requires an explicit warning and confirmation');
assert.match(html, /id="migration-kicker"[^>]*hidden[^>]*>Profile upgrade</,
  'the profile-upgrade label starts hidden for ordinary sign-in');
assert.match(main, /setMigrationPresentation\(false\);[\s\S]*migrationTitle\.textContent = 'Sign in';/,
  'ordinary sign-in uses the minimal non-migration presentation');
assert.match(main, /pendingLegacyMigration = true;[\s\S]*setMigrationPresentation\(true\);/,
  'the profile-upgrade presentation is enabled only for a legacy migration');
assert.match(main, /currentName = state\.session\.username;[\s\S]*setView\('lobby'\);[\s\S]*return true;/,
  'an authenticated session routes directly to the lobby');
assert.match(html, /id="admin-panel-link"[^>]*hidden/,
  'the admin link starts hidden before authentication completes');
assert.match(main, /adminPanelLink\.hidden = state\.session\.role !== 'admin'/,
  'the admin link is shown only for an admin session');
assert.match(style, /#admin-panel-link\[hidden\][\s\S]*?\{\s*display:\s*none/,
  'screen-link display styling cannot override the hidden admin link');
assert.doesNotMatch(main, /function submitName\(|setView\('intro'\)/,
  'the client no longer routes through Enter name');
assert.match(main, /authRequest\('\/api\/auth\/reset-password',[\s\S]*recoveryCode:[\s\S]*newPassword:/,
  'password recovery submits the recovery code and new password');
assert.match(main, /const result = await authRequest\('\/api\/auth\/migrate',[\s\S]*migrationForm\.reset\(\);/,
  'successful migration clears the password fields from the DOM');
assert.match(main, /const result = await authRequest\('\/api\/auth\/register',[\s\S]*migrationRegister\.reset\(\);/,
  'successful registration clears the password fields from the DOM');
assert.match(main, /migrationCreateNew\?\.addEventListener\('click', showLegacyRegistrationConfirmation\);[\s\S]*migrationCreateConfirmButton\?\.addEventListener\('click', \(\) => showRegistration\(true\)\);/,
  'the legacy registration path cannot skip its confirmation step');
assert.match(main, /function showRegistration\(fromLegacyProfile = false\) \{[\s\S]*pendingLegacyMigration && !fromLegacyProfile/,
  'only the confirmed legacy path may open registration while migration is pending');
assert.ok(
  main.indexOf('const renderFrameSamples = []') < main.indexOf('const netDebug = initNetDebug(NET_DEBUG)'),
  'performance frame metrics exist before the eagerly enabled debug panel samples them',
);
assert.match(main, /if \(changedView\) markViewEntry\(view\);/,
  'view entry animation only runs when the visible view actually changes');

const lobbyHandler = main.match(/net\.on\('lobby',[\s\S]*?\n\}\);/)?.[0] ?? '';
assert.ok(lobbyHandler, 'the global lobby handler exists');
assert.doesNotMatch(lobbyHandler, /applyMatchUpdate|renderMatchRoom/,
  'global lobby broadcasts do not route or reanimate the local match view');
assert.match(main, /if \(!activeWipeHasSwapped\) activeWipeSwap = swap;/,
  'overlapping transition packets keep the latest pending UI swap');
assert.match(main, /roundResults\.dataset\.entryKey !== entryKey/,
  'round results animate once per match round instead of once per render');
assert.match(style, /\.vote-pill\.fresh\s*\{[\s\S]*?animation: vote-hop/,
  'only newly added map votes run the vote animation');
assert.match(style, /\.match-row\.vvc-new-row\s*\{[\s\S]*?animation: vvc-stagger/,
  'only newly added matches run the lobby-row entrance animation');

console.log('AUTH UI TESTS OK: one player name, locked migration name and direct lobby routing');
