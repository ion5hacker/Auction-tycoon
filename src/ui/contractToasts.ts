import { formatYen } from '../i18n/format';
import { onGameStep } from '../store/gameStore';
import { useToast } from '../store/toastStore';
import { contractTemplateById } from '../data';

/** Toasts for big contracts: fulfilled (money and reputation), failed (deposit lost), a car the client rejected. */
export function installContractToasts(): () => void {
  return onGameStep((events) => {
    const show = useToast.getState().show;
    for (const e of events) {
      if (e.type === 'contract.done') {
        const deposit = contractTemplateById.get(e.templateId)?.deposit ?? 0;
        show('contracts.toast.done', { amount: formatYen(deposit + e.bonus), rep: String(e.reputation) });
      } else if (e.type === 'contract.failed') show('contracts.toast.failed', { rep: String(e.reputation) });
      else if (e.type === 'contract.rejected') show('contracts.toast.rejected');
    }
  });
}
