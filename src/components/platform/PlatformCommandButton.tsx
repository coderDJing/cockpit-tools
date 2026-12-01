import { invoke } from '@tauri-apps/api/core';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { Check, Copy, Terminal, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useEscCloseTopmost } from '../../hooks/useEscClose';
import { useModalFocusTrap } from '../../hooks/useModalFocusTrap';
import { usePlatformRuntimeSupport } from '../../hooks/usePlatformRuntimeSupport';
import { platformCliCommands, platformCliSkill, type CliAccountTarget } from '../../utils/platformCliSkill';
import './PlatformCommandButton.css';

type InstallStatus = 'available' | 'installed' | 'conflict' | 'unavailable';

export function PlatformCommandButton({ platform, label }: { platform: CliAccountTarget; label: string }) {
  const { t } = useTranslation();
  const isMac = usePlatformRuntimeSupport('macos-only');
  const isWindows = usePlatformRuntimeSupport('windows-only');
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<CliAccountTarget>(platform);
  const [status, setStatus] = useState<InstallStatus | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installError, setInstallError] = useState('');
  const [copiedItem, setCopiedItem] = useState('');
  const [copyError, setCopyError] = useState('');
  const dialog = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!open || !isMac) return;
    let active = true;
    void invoke<InstallStatus>('get_desktop_cli_install_status').then((value) => {
      if (active) setStatus(value);
    }).catch((error) => {
      if (active) setInstallError(String(error));
    });
    return () => { active = false; };
  }, [isMac, open]);

  useEscCloseTopmost(open, close, dialog);
  useModalFocusTrap(dialog, open);

  function close() {
    if (!installing) setOpen(false);
  }

  function show() {
    setTarget(platform);
    setStatus(null);
    setInstallError('');
    setCopiedItem('');
    setCopyError('');
    setOpen(true);
  }

  async function install() {
    setInstalling(true);
    setInstallError('');
    try {
      await invoke('install_desktop_cli_command');
      setStatus('installed');
    } catch (error) {
      if (error === 'conflict' || error === 'unavailable') {
        setStatus(error);
      } else {
        setInstallError(String(error));
      }
    } finally {
      setInstalling(false);
    }
  }

  async function copy(content: string, item = content) {
    try {
      await writeText(content);
      setCopiedItem(item);
      setCopyError('');
    } catch {
      setCopiedItem('');
      setCopyError(item);
    }
  }

  if (!isMac && !isWindows) return null;

  const hasCodebuddyModes = platform === 'codebuddy_cn';
  const isCodebuddyCli = target === 'codebuddy_cn_cli';
  const hasRateLimits = hasCodebuddyModes || isCodebuddyCli;
  const targetLabel = isCodebuddyCli ? `${label} CLI` : label;
  const skillCopyItem = `skill:${target}`;
  const skillCopied = copiedItem === skillCopyItem;
  const examples = platformCliCommands(target);
  const commands = [
    { label: t('settings.desktopCli.list'), value: examples.list },
    {
      label: t(hasRateLimits ? 'settings.desktopCli.creditsAndLimits' : 'settings.desktopCli.quota'),
      value: examples.quota,
    },
    {
      label: t(isCodebuddyCli ? 'settings.desktopCli.launch' : 'common.shared.switchAccount'),
      value: examples.switchAccount,
      effect: hasCodebuddyModes
        ? t(isCodebuddyCli ? 'settings.desktopCli.cliEffect' : 'settings.desktopCli.desktopEffect')
        : undefined,
    },
  ];
  const installNotes = {
    available: t('settings.desktopCli.description'),
    conflict: t('settings.desktopCli.conflict'),
    unavailable: t('settings.desktopCli.unavailable'),
    installed: null,
  };
  const installNote = status ? installNotes[status] : installError ? null : t('common.loading');

  return (
    <>
      <button className="btn btn-secondary btn-sm platform-command-trigger" type="button"
        onClick={show} aria-haspopup="dialog" aria-expanded={open}>
        <Terminal size={15} aria-hidden="true" />
        {t('settings.desktopCli.entry')}
      </button>
      {open && createPortal(
        <div className="modal-overlay" onClick={close}>
          <div className="modal platform-command-panel" ref={dialog} role="dialog" aria-modal="true"
            aria-labelledby={titleId} tabIndex={-1} onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h2 id={titleId}>{t('settings.desktopCli.platformTitle', { platform: targetLabel })}</h2>
              <button type="button" className="modal-close" disabled={installing}
                onClick={close} aria-label={t('common.close')}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="modal-body platform-command-body">
              <div className="platform-command-toolbar">
                {hasCodebuddyModes && (
                  <div className="platform-command-modes" role="group" aria-label={label}>
                    <button type="button" aria-pressed={!isCodebuddyCli}
                      onClick={() => setTarget('codebuddy_cn')}>
                      {t('settings.desktopCli.desktop')}
                    </button>
                    <button type="button" aria-pressed={isCodebuddyCli}
                      onClick={() => setTarget('codebuddy_cn_cli')}>
                      CLI
                    </button>
                  </div>
                )}
                <button type="button"
                  className={`btn btn-sm platform-command-copy-skill ${isMac && status !== 'installed' ? 'btn-secondary' : 'btn-primary'}`}
                  onClick={() => void copy(platformCliSkill(target, targetLabel), skillCopyItem)}>
                  {skillCopied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                  <span aria-live="polite">{t(skillCopied ? 'common.copied' : 'settings.desktopCli.copySkill')}</span>
                </button>
              </div>
              {copyError === skillCopyItem && <p className="platform-command-error" role="alert">{t('settings.desktopCli.skillCopyFailed')}</p>}
              {isMac && (
                <div className="platform-command-install">
                  <div aria-live="polite">
                    {status === 'available' && <strong>{t('settings.desktopCli.notInstalled')}</strong>}
                    {status === 'installed' && (
                      <strong className="platform-command-installed">
                        <Check size={15} aria-hidden="true" />
                        {t('settings.desktopCli.installed')}
                      </strong>
                    )}
                    {installNote && <p>{installNote}</p>}
                    {installError && <p className="platform-command-error" role="alert">{installError}</p>}
                  </div>
                  {status === 'available' && (
                    <button className="btn btn-primary btn-sm" type="button" disabled={installing} onClick={() => void install()}>
                      {t(installing ? 'common.processing' : 'settings.desktopCli.install')}
                    </button>
                  )}
                </div>
              )}
              <p className="platform-command-note">
                {t(isWindows ? 'settings.desktopCli.windowsUsage' : 'settings.desktopCli.usage')}
              </p>
              <ul className="platform-command-list">
                {commands.map(({ label: commandLabel, value, effect }) => (
                  <li key={value}>
                    <div className="platform-command-label">{commandLabel}</div>
                    {effect && <p className="platform-command-note">{effect}</p>}
                    <div className="platform-command-code">
                      <code>{value}</code>
                      <button type="button" className="btn btn-secondary btn-sm platform-command-copy"
                        onClick={() => void copy(value)} aria-label={`${t('common.copy')} · ${commandLabel}`}>
                        {copiedItem === value ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                        {t(copiedItem === value ? 'common.copied' : 'common.copy')}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="platform-command-note">{t('settings.desktopCli.accountHint')}</p>
              {commands.some(({ value }) => value === copyError) && (
                <p className="platform-command-error" role="alert">{t('settings.desktopCli.copyFailed')}</p>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
