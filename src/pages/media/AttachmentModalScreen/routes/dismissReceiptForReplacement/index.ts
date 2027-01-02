import Navigation from '@libs/Navigation/Navigation';

/** The scanner builds its route from the screen underneath the receipt. */
function dismissReceiptForReplacement(_receiptKey: string, openScanner: () => void) {
    Navigation.dismissModal({afterTransition: openScanner});
}

export default dismissReceiptForReplacement;
