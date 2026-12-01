import type { PlatformId } from '../types/platform';

export type CliAccountTarget = Exclude<PlatformId, 'codex_api_service' | 't3code'> | 'codebuddy_cn_cli';

export function platformCliCommands(target: CliAccountTarget) {
  return {
    list: 'cockpit-cli account list ' + target + ' --json',
    quota: 'cockpit-cli account quota ' + target + ' "ACCOUNT_ID" --json',
    switchAccount: 'cockpit-cli account switch ' + target + ' "ACCOUNT_ID"',
  };
}

export function platformCliSkill(target: CliAccountTarget, label: string): string {
  const commands = platformCliCommands(target);
  const startsSession = target === 'codebuddy_cn_cli';
  const hasRateLimits = target === 'codebuddy_cn' || startsSession;
  const action = startsSession ? 'start a new CLI session with a specified account' : 'switch the selected account';
  const query = hasRateLimits ? 'check credits and rate limits' : 'check account quota';
  const description = 'Use cockpit-cli to list ' + label + ' accounts, ' + query + ', or ' + action + '.';
  const fence = '```';
  const lines = [
    '---',
    'name: cockpit-' + target.replace(/_/g, '-'),
    'description: ' + JSON.stringify(description),
    '---',
    '',
    '# ' + label + ' account commands',
    '',
    'Use the local cockpit-cli and keep Cockpit Tools running under the same user. Check that the command is available with cockpit-cli --help.',
    '',
    '## List accounts and resolve the account ID',
    '',
    fence + 'text',
    commands.list,
    fence,
    '',
    'Read the JSON array and use the exact id field from the matching account. Ask which account to use if the request matches several entries. Replace ACCOUNT_ID with the chosen id in the commands below.',
    '',
    '## Read quota',
    '',
    fence + 'text',
    commands.quota,
    fence,
    '',
    'Read quota.status and quota.data. Report unavailable or stale information as such.',
  ];

  if (hasRateLimits) {
    lines.push(
      'Read rateLimit.status and rateLimit.entries for account or model restrictions. Report resetAtMs as the expected reset and recoveredAtMs as observed recovery. If the reset has elapsed and recovery is unconfirmed, say so.',
    );
  }

  lines.push(
    '',
    startsSession ? '## Start a new CLI session' : '## Switch accounts',
    '',
    fence + 'text',
    commands.switchAccount + ' --json',
    fence,
    '',
    startsSession
      ? 'Use this command when the user asks to launch a session with the selected account. It applies to that new session only. Report cli_launch_dispatched as a launch request sent.'
      : 'Use this command when the user asks to switch to the selected account. Report the returned effect and warnings.',
    '',
    'Parse standard output as JSON when the command succeeds. If it fails, report the error from standard error.',
    '',
  );
  return lines.join('\n');
}
