// Confirm dialog (native <dialog>, Cancel focused first because the action is destructive). Owner: Uma.

/**
 * @param {{title:string, body:string, confirm:string, cancel:string}} copy
 * @returns {Promise<boolean>} true if the user confirmed
 */
export function confirmDialog(copy) {
  const dlg = document.getElementById('dlg-confirm');
  const ok = document.getElementById('dlg-confirm-ok');
  const cancel = document.getElementById('dlg-confirm-cancel');
  document.getElementById('dlg-confirm-title').textContent = copy.title;
  document.getElementById('dlg-confirm-body').textContent = copy.body;
  ok.textContent = copy.confirm;
  cancel.textContent = copy.cancel;
  return new Promise((resolve) => {
    const onOk = () => dlg.close('confirm');
    const onCancel = () => dlg.close('cancel');
    const onClose = () => {
      ok.removeEventListener('click', onOk);
      cancel.removeEventListener('click', onCancel);
      resolve(dlg.returnValue === 'confirm');
    };
    ok.addEventListener('click', onOk);
    cancel.addEventListener('click', onCancel);
    dlg.addEventListener('close', onClose, { once: true });
    dlg.returnValue = '';
    dlg.showModal();
    cancel.focus();
  });
}
