import Navigation from '@libs/Navigation/Navigation';

import dismissReceiptForReplacement from '@pages/media/AttachmentModalScreen/routes/dismissReceiptForReplacement';
import dismissReceiptForReplacementOnAndroid from '@pages/media/AttachmentModalScreen/routes/dismissReceiptForReplacement/index.android';

import NAVIGATORS from '@src/NAVIGATORS';
import SCREENS from '@src/SCREENS';

const form = {key: 'draft', name: NAVIGATORS.RIGHT_MODAL_NAVIGATOR};
const preview = {key: 'preview', name: SCREENS.MONEY_REQUEST.RECEIPT_PREVIEW};
let mockRoutes: Array<{key: string; name: string}>;

jest.mock('@libs/Navigation/Navigation', () => ({
    __esModule: true,
    default: {dismissModal: jest.fn()},
    navigationRef: {getRootState: () => ({routes: mockRoutes})},
}));

describe('Replace receipt', () => {
    beforeEach(() => {
        jest.mocked(Navigation.dismissModal).mockReset();
        mockRoutes = [form, preview];
    });

    it('opens the scanner on the exposed form before the animation ends and ignores a second press', () => {
        // Given the modal pop updates the stack before the exit animation completes
        jest.mocked(Navigation.dismissModal).mockImplementation(() => {
            mockRoutes.pop();
        });
        const openScanner = jest.fn(() => mockRoutes.at(-1)?.key);

        // When Replace is pressed twice before the preview disappears
        dismissReceiptForReplacementOnAndroid(preview.key, openScanner);
        dismissReceiptForReplacementOnAndroid(preview.key, openScanner);

        // Then the dynamic scan route is built from the original draft exactly once
        expect(openScanner).toHaveReturnedWith(form.key);
        expect(openScanner).toHaveBeenCalledTimes(1);
        expect(Navigation.dismissModal).toHaveBeenCalledTimes(1);
    });

    it.each([
        ['blocked', [form, preview]],
        ['redirected', [{...form, key: 'other'}]],
    ] as const)('does not start a scanner when the dismissal is %s', (_reason, routes) => {
        // Given the pop cannot expose the expected form
        jest.mocked(Navigation.dismissModal).mockImplementation(() => {
            mockRoutes = [...routes];
        });
        const openScanner = jest.fn();

        // When the user asks to replace the receipt
        dismissReceiptForReplacementOnAndroid(preview.key, openScanner);

        // Then the app never builds a scanner route against an unrelated screen
        expect(Navigation.dismissModal).toHaveBeenCalledTimes(1);
        expect(openScanner).not.toHaveBeenCalled();
    });

    it.each([
        ['a saved receipt', dismissReceiptForReplacementOnAndroid, [form, {...preview, name: SCREENS.TRANSACTION_RECEIPT}]],
        ['an odometer photo', dismissReceiptForReplacementOnAndroid, [form, {...preview, name: SCREENS.MONEY_REQUEST.ODOMETER_PREVIEW}]],
        ['a preview without a form underneath', dismissReceiptForReplacementOnAndroid, [preview]],
        ['a draft on other platforms', dismissReceiptForReplacement, [form, preview]],
    ] as const)('waits for dismissal for %s', (_scenario, dismissReceipt, routes) => {
        // Given a flow where opening the scanner during dismissal isn't supported
        mockRoutes = [...routes];
        const openScanner = jest.fn();

        // When Replace dismisses this viewer
        dismissReceipt(preview.key, openScanner);

        // Then the original navigation still waits for the exit animation
        expect(openScanner).not.toHaveBeenCalled();
        expect(Navigation.dismissModal).toHaveBeenCalledWith({afterTransition: openScanner});
    });
});
