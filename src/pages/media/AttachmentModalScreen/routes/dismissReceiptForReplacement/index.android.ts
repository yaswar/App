/**
 * Replaces a draft receipt from the form that opened its preview.
 * Android can push the scanner once the form is active, while the preview is still sliding away.
 */
import Navigation, {navigationRef} from '@libs/Navigation/Navigation';

import NAVIGATORS from '@src/NAVIGATORS';
import SCREENS from '@src/SCREENS';

function dismissReceiptForReplacement(receiptKey: string, openScanner: () => void) {
    const routes = navigationRef.getRootState()?.routes;
    const receipt = routes?.at(-1);
    // A second press during dismissal must not pop the form or the new scanner.
    if (receipt?.key !== receiptKey) {
        return;
    }

    const form = routes?.at(-2);
    if (receipt.name !== SCREENS.MONEY_REQUEST.RECEIPT_PREVIEW || form?.name !== NAVIGATORS.RIGHT_MODAL_NAVIGATOR) {
        Navigation.dismissModal({afterTransition: openScanner});
        return;
    }

    Navigation.dismissModal();
    // The dynamic route reads the active path. A prevented or redirected pop would give it the wrong base.
    if (navigationRef.getRootState()?.routes.at(-1)?.key === form.key) {
        openScanner();
    }
}

export default dismissReceiptForReplacement;
