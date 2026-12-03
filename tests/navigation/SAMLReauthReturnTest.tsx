import {render} from '@testing-library/react-native';

import {LocaleContextProvider} from '@components/LocaleContextProvider';

import PublicScreens from '@libs/Navigation/AppNavigator/PublicScreens';
import getAdaptedStateFromPath from '@libs/Navigation/helpers/getAdaptedStateFromPath';
import Navigation from '@libs/Navigation/Navigation';
import navigationRef from '@libs/Navigation/navigationRef';

import {signInWithShortLivedAuthToken} from '@userActions/Session';

import NAVIGATORS from '@src/NAVIGATORS';
import ONYXKEYS from '@src/ONYXKEYS';
import SCREENS from '@src/SCREENS';

import {NavigationContainer} from '@react-navigation/native';
import React from 'react';
import {View} from 'react-native';
import Onyx from 'react-native-onyx';

import waitForBatchedUpdatesWithAct from '../utils/waitForBatchedUpdatesWithAct';

function mockSignInPage() {
    return <View testID="sign-in-page" />;
}

jest.mock('@pages/signin/SignInPage', () => mockSignInPage);
jest.mock('@pages/ConnectionCompletePage', () => () => null);
jest.mock('@pages/signin/SAMLSignInPage', () => () => null);
jest.mock('@pages/UnlinkLoginPage', () => () => null);
jest.mock('@pages/ValidateLoginPage', () => () => null);
jest.mock('@pages/ErrorPage/SessionExpiredPage', () => () => null);
jest.mock('@components/FullscreenLoadingIndicator', () => () => null);
jest.mock('@libs/Navigation/AppNavigator/Navigators/TestToolsModalNavigator', () => () => null);
jest.mock('@libs/Navigation/AppNavigator/useRootNavigatorScreenOptions', () => () => ({basicModalNavigator: {}}));
jest.mock('@hooks/useTheme', () => () => ({overlay: '#000000'}));
jest.mock('@hooks/useStyleUtils', () => () => ({getBackgroundColorWithOpacityStyle: () => ({}), getSafeAreaInsets: (insets: unknown) => insets}));

jest.mock('@userActions/Session', () => ({
    signInWithShortLivedAuthToken: jest.fn(() => Promise.resolve()),
    signInWithSupportAuthToken: jest.fn(),
    setAccountError: jest.fn(),
}));

describe('SAML reauthentication return navigation', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await Onyx.clear();
        await waitForBatchedUpdatesWithAct();
    });

    it('replaces the public /transition route cleanly via Navigation.resetToAppRoot instead of leaving /transition under TAB_NAVIGATOR', async () => {
        // Given a preserved filtered Search URL and account.isLoading true from forced SAML reauthentication
        const savedSearchPath = '/search?q=type:expense-report%20status:outstanding';
        await Onyx.set(ONYXKEYS.ACCOUNT, {isLoading: true});
        await Onyx.set(ONYXKEYS.LAST_VISITED_PATH, savedSearchPath);
        await waitForBatchedUpdatesWithAct();

        const transitionInitialState = getAdaptedStateFromPath('/transition?shortLivedAuthToken=saml-token&isSAML=true');

        // When PublicScreens mounts directly on /transition for the SAML IdP return
        render(
            <LocaleContextProvider>
                <NavigationContainer
                    ref={navigationRef}
                    initialState={transitionInitialState}
                    onReady={() => {
                        Navigation.setIsNavigationReady();
                    }}
                >
                    <PublicScreens />
                </NavigationContainer>
            </LocaleContextProvider>,
        );
        await waitForBatchedUpdatesWithAct();

        // Then LogInWithShortLivedAuthTokenPage redeems the token with lastVisitedPath and removes /transition completely from the stack
        expect(signInWithShortLivedAuthToken).toHaveBeenCalledWith('saml-token', undefined, true, savedSearchPath, undefined);
        const rootRoutes = navigationRef.getRootState().routes.map((route) => route.name);
        expect(rootRoutes).toEqual([NAVIGATORS.TAB_NAVIGATOR]);
        expect(rootRoutes).not.toContain(SCREENS.TRANSITION_BETWEEN_APPS);
    });
});
