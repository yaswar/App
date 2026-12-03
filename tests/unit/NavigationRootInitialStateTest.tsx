import {render} from '@testing-library/react-native';

import getAdaptedStateFromPath from '@libs/Navigation/helpers/getAdaptedStateFromPath';
import getPathFromState from '@libs/Navigation/helpers/getPathFromState';
import navigationRef from '@libs/Navigation/navigationRef';
import NavigationRoot from '@libs/Navigation/NavigationRoot';
import type {State} from '@libs/Navigation/types';

import CONST from '@src/CONST';
import NAVIGATORS from '@src/NAVIGATORS';
import ONYXKEYS from '@src/ONYXKEYS';
import type {Route} from '@src/ROUTES';
import ROUTES from '@src/ROUTES';
import SCREENS from '@src/SCREENS';

import type {NavigationState} from '@react-navigation/native';
import type * as ReactNavigation from '@react-navigation/native';

import React from 'react';
import Onyx from 'react-native-onyx';

import getOnyxValue from '../utils/getOnyxValue';
import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';

// The `mock` prefix lets the hoisted jest.mock factory capture the initial state and readiness callback NavigationRoot computes.
let mockCapturedInitialState: State | undefined;
let mockCapturedOnReady: (() => void) | undefined;

jest.mock('@react-navigation/native', () => {
    const actualNav = jest.requireActual<typeof ReactNavigation>('@react-navigation/native');
    return {
        ...actualNav,
        NavigationContainer: ({initialState, onReady}: {initialState?: State; onReady?: () => void}) => {
            mockCapturedInitialState = initialState;
            mockCapturedOnReady = onReady;
            return null;
        },
    };
});
jest.mock('@libs/Navigation/AppNavigator', () => () => null);
jest.mock('@libs/NavigationFocusReturn', () => ({setupNavigationFocusReturn: jest.fn(), teardownNavigationFocusReturn: jest.fn()}));
jest.mock('@src/libs/telemetry/useStartSpansOnRender', () => jest.fn());
jest.mock('@hooks/useTheme', () => () => ({appBG: '#000000', colorScheme: 'dark'}));
jest.mock('@hooks/useResponsiveLayout', () => () => ({shouldUseNarrowLayout: true}));

const DISTANCE_EDIT_ROUTE = ROUTES.MONEY_REQUEST_STEP_DISTANCE.getRoute(CONST.IOU.ACTION.EDIT, CONST.IOU.TYPE.SUBMIT, '1', '2');

describe('NavigationRoot initial state', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.restoreAllMocks();
        mockCapturedInitialState = undefined;
        mockCapturedOnReady = undefined;
        await Onyx.clear();
        await waitForBatchedUpdates();
    });

    it('restores the last visited path on a cold start for a public domain account', async () => {
        // Given a signed-in user with a public domain email (e.g. gmail.com) who had the distance editor open
        await Onyx.set(ONYXKEYS.ACCOUNT, {isFromPublicDomain: true});
        await waitForBatchedUpdates();

        // When the native app cold starts without a deep link, so there is no initial URL
        render(
            <NavigationRoot
                authenticated
                lastVisitedPath={DISTANCE_EDIT_ROUTE as Route}
                initialUrl={null}
                onReady={() => {}}
            />,
        );

        // Then the saved page is restored, because the email domain must not change which screen the user returns to
        if (!mockCapturedInitialState) {
            throw new Error('NavigationRoot did not restore an initial state');
        }
        expect(getPathFromState(mockCapturedInitialState)).toBe(getPathFromState(getAdaptedStateFromPath(DISTANCE_EDIT_ROUTE as Route)));
    });

    it('does not restore the last visited path when the user is signed out', async () => {
        // Given a public domain account whose session is no longer authenticated
        await Onyx.set(ONYXKEYS.ACCOUNT, {isFromPublicDomain: true});
        await waitForBatchedUpdates();

        // When the native app cold starts without a deep link
        render(
            <NavigationRoot
                authenticated={false}
                lastVisitedPath={DISTANCE_EDIT_ROUTE as Route}
                initialUrl={null}
                onReady={() => {}}
            />,
        );

        // Then React Navigation picks the initial state, so a signed-out user can't land on a protected page
        expect(mockCapturedInitialState).toBeUndefined();
    });

    it('sends a copilot who opens an onboarding link to Home', async () => {
        // Given a copilot acting for an account that has not finished onboarding
        await Onyx.set(ONYXKEYS.ACCOUNT, {delegatedAccess: {delegate: 'copilot@test.com'}});
        await Onyx.set(ONYXKEYS.NVP_ONBOARDING, {hasCompletedGuidedSetupFlow: false});
        await waitForBatchedUpdates();

        // When the app starts from an onboarding link
        render(
            <NavigationRoot
                authenticated
                lastVisitedPath={ROUTES.HOME}
                initialUrl={`${CONST.NEW_EXPENSIFY_URL}${ROUTES.ONBOARDING_PURPOSE.route}`}
                onReady={() => {}}
            />,
        );

        // Then the app opens Home, because the initial state never passes through OnboardingGuard
        if (!mockCapturedInitialState) {
            throw new Error('NavigationRoot did not set an initial state');
        }
        expect(getPathFromState(mockCapturedInitialState)).toBe(getPathFromState(getAdaptedStateFromPath(ROUTES.HOME)));
    });
});

describe('NavigationRoot last visited path seeding', () => {
    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.restoreAllMocks();
        mockCapturedInitialState = undefined;
        mockCapturedOnReady = undefined;
        await Onyx.clear();
        await waitForBatchedUpdates();
    });

    it('seeds lastVisitedPath on ready for an authenticated initial search route', async () => {
        // Given an authenticated user cold-starting or reloading directly on a filtered search URL
        const searchRoute = '/search?q=type:expense-report%20status:outstanding';
        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
        const searchState = getAdaptedStateFromPath(searchRoute) as unknown as NavigationState;
        jest.spyOn(navigationRef, 'getRootState').mockReturnValue(searchState);
        jest.spyOn(navigationRef, 'getCurrentRoute').mockReturnValue(undefined);

        render(
            <NavigationRoot
                authenticated
                lastVisitedPath={ROUTES.HOME}
                initialUrl={null}
                onReady={() => {}}
            />,
        );

        // When React Navigation finishes initializing and invokes onReady
        mockCapturedOnReady?.();
        await waitForBatchedUpdates();

        // Then the initial search URL is recorded even though onStateChange does not fire on mount
        expect(await getOnyxValue(ONYXKEYS.LAST_VISITED_PATH)).toBe(getPathFromState(searchState));
    });

    it('drops a top Test Tools modal route when seeding lastVisitedPath after a direct /test-tools reload', async () => {
        // Given an authenticated reload onto /test-tools sitting over a filtered search route
        const searchRoute = '/search?q=status:outstanding';
        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
        const searchState = getAdaptedStateFromPath(searchRoute) as unknown as NavigationState;
        const reloadState: NavigationState = {
            ...searchState,
            index: searchState.routes.length,
            routeNames: [...searchState.routes.map((route) => route.name), NAVIGATORS.TEST_TOOLS_MODAL_NAVIGATOR],
            routes: [
                ...searchState.routes,
                {
                    key: 'test-tools',
                    name: NAVIGATORS.TEST_TOOLS_MODAL_NAVIGATOR,
                    state: {index: 0, routes: [{key: 'tt-root', name: SCREENS.TEST_TOOLS_MODAL.ROOT}]},
                },
            ],
        };
        jest.spyOn(navigationRef, 'getRootState').mockReturnValue(reloadState);
        jest.spyOn(navigationRef, 'getCurrentRoute').mockReturnValue(undefined);

        render(
            <NavigationRoot
                authenticated
                lastVisitedPath={ROUTES.HOME}
                initialUrl={null}
                onReady={() => {}}
            />,
        );

        // When navigation becomes ready with the Test Tools modal sitting on top of Search
        mockCapturedOnReady?.();
        await waitForBatchedUpdates();

        // Then the underlying search path is saved rather than /test-tools or stale /home
        expect(await getOnyxValue(ONYXKEYS.LAST_VISITED_PATH)).toBe(getPathFromState(searchState));
    });

    it('does not seed lastVisitedPath on ready when signed out', async () => {
        // Given an unauthenticated session where a prior search path is preserved for SAML return
        await Onyx.set(ONYXKEYS.LAST_VISITED_PATH, '/search?q=status:outstanding');
        await waitForBatchedUpdates();
        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion
        const signInState = getAdaptedStateFromPath(ROUTES.HOME) as unknown as NavigationState;
        jest.spyOn(navigationRef, 'getRootState').mockReturnValue(signInState);
        jest.spyOn(navigationRef, 'getCurrentRoute').mockReturnValue(undefined);

        render(
            <NavigationRoot
                authenticated={false}
                lastVisitedPath={ROUTES.HOME}
                initialUrl={null}
                onReady={() => {}}
            />,
        );

        // When navigation becomes ready while signed out
        mockCapturedOnReady?.();
        await waitForBatchedUpdates();

        // Then the preserved search URL stays intact
        expect(await getOnyxValue(ONYXKEYS.LAST_VISITED_PATH)).toBe('/search?q=status:outstanding');
    });
});
