import { invoke } from '@tauri-apps/api/core';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useEscCloseTopmost } from '../hooks/useEscClose';
import { useModalFocusTrap } from '../hooks/useModalFocusTrap';
import { usePlatformRuntimeSupport } from '../hooks/usePlatformRuntimeSupport';

type InstallStatus = 'available' | 'installed' | 'conflict' | 'unavailable';
const PROMPT_SEEN_KEY = 'cockpit.desktop-cli.macos-prompt-seen';

function hasSeenPrompt(): boolean {
  try { return localStorage.getItem(PROMPT_SEEN_KEY) === '1'; } catch { return false; }
}

function rememberPrompt(): void {
  try { localStorage.setItem(PROMPT_SEEN_KEY, '1'); } catch { /* Local storage may be disabled. */ }
}

export function MacShellCommandInstall({ firstLaunch = false }: { firstLaunch?: boolean }) {
  const { t } = useTranslation();
  const isMac = usePlatformRuntimeSupport('macos-only');
  const [status, setStatus] = useState<InstallStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogTitle = useId();

  useEffect(() => {
    if (!isMac || (firstLaunch && hasSeenPrompt())) return;
    let cancelled = false;
    void invoke<InstallStatus>('get_desktop_cli_install_status').then((value) => {
      if (cancelled) return;
      setStatus(value);
      if (firstLaunch && value === 'available') setOpen(true);
    }).catch(() => { if (!cancelled) setStatus('unavailable'); });
    return () => { cancelled = true; };
  }, [firstLaunch, isMac]);

  function close() {
    if (installing) return;
    if (firstLaunch) rememberPrompt();
    setOpen(false);
    setError(null);
  }

  useEscCloseTopmost(open, close, dialogRef);
  useModalFocusTrap(dialogRef, open);
  useEffect(() => { if (open) cancelRef.current?.focus(); }, [open]);

  async function install() {
    setInstalling(true);
    setError(null);
    try {
      await invoke('install_desktop_cli_command');
      setStatus('installed');
      rememberPrompt();
    } catch (failure) {
      if (failure === 'conflict' || failure === 'unavailable') setStatus(failure);
      else setError(String(failure));
    } finally {
      setInstalling(false);
    }
  }

  if (!isMac || status === null) return null;
  const title = t('settings.desktopCli.title');
  const label = t('settings.desktopCli.install');
  const description = {
    available: t('settings.desktopCli.description'),
    installed: t('settings.desktopCli.installed'),
    conflict: t('settings.desktopCli.conflict'),
    unavailable: t('settings.desktopCli.unavailable'),
  }[status];

  return <>
    {!firstLaunch && <div className="settings-row">
      <div className="row-label">
        <div className="row-title">{title}</div>
        <div className="row-desc">{description}</div>
      </div>
      {status === 'available' && <div className="row-control">
        <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>{label}</button>
      </div>}
    </div>}
    {open && createPortal(<div className="modal-overlay">
      <div className="modal confirm-modal" role="dialog" aria-modal="true" aria-labelledby={dialogTitle}
        tabIndex={-1} ref={dialogRef}>
        <div className="modal-header"><h2 id={dialogTitle}>{title}</h2></div>
        <div className="modal-body">
          <p>{description}</p>
          {error && <p role="alert">{t('common.failed')} {error}</p>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" ref={cancelRef} onClick={close} disabled={installing}>
            {status === 'available' ? t('common.cancel') : t('common.close')}
          </button>
          {status === 'available' && <button type="button" className="btn btn-primary" onClick={() => void install()} disabled={installing}>
            {installing ? t('common.processing', 'Processing…') : label}
          </button>}
        </div>
      </div>
    </div>, document.body)}
  </>;
}
