import { Route, Routes } from '@angular/router';
import { LINKS_SCOPE } from './features/links/models/links-scope.const';
import { APP_PATH } from './models/app-path.const';
import { authOnly, guestOnly, landingGuestOnly, redirectToSignIn } from './core/auth/auth.guards';
import { loadLibraryPage } from './features/library/load-library-page';
import { loadLandingPage } from './features/landing/load-landing-page';
import { adminOnly } from './features/admin/admin.guard';
import { tidyAiOn } from './features/ai/pages/tidy/tidy.guard';
import { askLeaveGuard } from './features/ai/pages/ask/ask-leave.guard';
import { unsavedLeaveGuard } from './core/unsaved/unsaved-leave.guard';
import { unsavedDialogsGuard } from './core/unsaved/unsaved-dialogs.guard';

const libraryPage = loadLibraryPage;
const settingsRoutes = () => import('./features/settings/settings.routes');
const adminRoutes = () => import('./features/admin/admin.routes');
const recentPage = () => import('./features/links/pages/recent/recent.page');
const phoneLibraryPage = () => import('./features/library/pages/phone-library/phone-library.page');
const trashPage = () => import('./features/trash/trash.page');
const remindersPage = () => import('./features/reminders/reminders.page');
const revisitPage = () => import('./features/revisit/revisit.page');
const tagsPage = () => import('./features/tags/pages/tags-page/tags.page');
const sharePage = () => import('./features/share/share.page');
const tidyPage = () => import('./features/ai/pages/tidy/tidy.page');
const askPage = () => import('./features/ai/pages/ask/ask.page');
const todayPage = () => import('./features/today/today.page');
const highlightsPage = () => import('./features/highlights/highlights.page');
const importPage = () => import('./features/import/import.page');

/** The real pages. `app.routes.ts` serves them as they are; the e2e build adds a test page. */
export const pageRoutes: Routes = [
  // `/` is the landing for a guest and the app shell for a signed-in user (no redirect flicker).
  {
    path: '',
    // Does not wait for the session without a session hint: a first visit never waits for the API.
    canMatch: [landingGuestOnly],
    // A lazy chunk (#339: eager it was ~130 kB of the initial bundle), started from `main.ts`
    // before the session answers, so it is there when the guard lets the landing through.
    loadComponent: loadLandingPage,
  },
  {
    path: '',
    canMatch: [authOnly],
    // An open form dialog with input asks "Discard changes?" before any navigation, Back included.
    canActivateChild: [unsavedDialogsGuard],
    canDeactivate: [unsavedDialogsGuard],
    loadComponent: () => import('./shell/app-shell.component'),
    children: [
      { path: '', pathMatch: 'full', redirectTo: APP_PATH.Links },
      { path: APP_PATH.Today, loadComponent: todayPage },
      { path: APP_PATH.Library, loadComponent: phoneLibraryPage },
      { path: APP_PATH.Tags, loadComponent: tagsPage },
      {
        path: APP_PATH.Ask,
        canDeactivate: [askLeaveGuard],
        loadComponent: askPage,
      },
      { path: APP_PATH.Links, loadComponent: libraryPage, data: { scope: LINKS_SCOPE.All } },
      {
        path: APP_PATH.Unsorted,
        loadComponent: libraryPage,
        data: { scope: LINKS_SCOPE.Unsorted },
      },
      { path: APP_PATH.Tidy, canActivate: [tidyAiOn], loadComponent: tidyPage },
      {
        path: APP_PATH.Favorites,
        loadComponent: libraryPage,
        data: { scope: LINKS_SCOPE.Favorites },
      },
      {
        path: `${APP_PATH.Folders}/:folderId`,
        loadComponent: libraryPage,
        data: { scope: LINKS_SCOPE.Folder },
      },
      { path: APP_PATH.Recent, loadComponent: recentPage },
      { path: APP_PATH.Reminders, loadComponent: remindersPage },
      { path: APP_PATH.Revisit, loadComponent: revisitPage },
      { path: APP_PATH.Highlights, loadComponent: highlightsPage },
      { path: APP_PATH.Trash, loadComponent: trashPage },
      { path: APP_PATH.Import, canDeactivate: [unsavedLeaveGuard], loadComponent: importPage },
      { path: APP_PATH.Settings, loadChildren: settingsRoutes },
      { path: APP_PATH.Admin, canActivate: [adminOnly], loadChildren: adminRoutes },
    ],
  },
  // The landing for everyone (#270): "About Shelfmark" in the account menu; signed-in people see
  // "Back to my shelf" and "What's new". The same lazy component as `/`.
  { path: APP_PATH.About, loadComponent: loadLandingPage },
  // Public on purpose (no guard): guests, signed-in users and the OAuth consent screen reach it.
  { path: APP_PATH.Privacy, loadComponent: () => import('./features/privacy/privacy.page') },
  // The public changelog (#424): no guard, like the privacy policy.
  { path: APP_PATH.Changelog, loadComponent: () => import('./features/changelog/changelog.page') },
  // The Help center (Shelf 17-help): public, outside the shell, so it opens in its own tab.
  { path: APP_PATH.Help, loadComponent: () => import('./features/help/help.page') },
  {
    path: `${APP_PATH.Help}/:articleId`,
    loadComponent: () => import('./features/help/pages/help-article/help-article.page'),
  },
  // A public collection (#276): no guard, outside the shell; guests and signed-in people alike.
  {
    path: `${APP_PATH.Collection}/:token`,
    loadComponent: () => import('./features/sharing/public-collection.page'),
  },
  // Shared highlights of an article (ADR 0063): public, outside the shell; guests and signed-in people alike.
  {
    path: `${APP_PATH.SharedHighlights}/:token`,
    loadComponent: () => import('./features/sharing/shared-highlights.page'),
  },
  // Starts a demo session (or goes to the library when already signed in).
  { path: APP_PATH.Demo, loadComponent: () => import('./features/auth/demo-start.page') },
  // Web Share Target (Android): outside the shell, a quick save sheet. Signed-in only.
  { path: APP_PATH.Share, canMatch: [authOnly], loadComponent: sharePage },
  // A guest on a protected URL: to sign-in, then back.
  { path: APP_PATH.Today, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Library, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Tags, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Ask, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Links, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Unsorted, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Tidy, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Favorites, canActivate: [redirectToSignIn], children: [] },
  { path: `${APP_PATH.Folders}/:folderId`, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Recent, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Reminders, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Revisit, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Highlights, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Trash, canActivate: [redirectToSignIn], children: [] },
  { path: APP_PATH.Import, canActivate: [redirectToSignIn], children: [] },
  // The sections are children (`/settings/account`): any depth leads to sign-in and back.
  {
    path: APP_PATH.Settings,
    canActivate: [redirectToSignIn],
    children: [{ path: '**', children: [] }],
  },
  {
    path: APP_PATH.Admin,
    canActivate: [redirectToSignIn],
    children: [{ path: '**', children: [] }],
  },
  // `state.url` keeps the whole query, so the shared data survives the sign-in.
  { path: APP_PATH.Share, canActivate: [redirectToSignIn], children: [] },
  {
    path: APP_PATH.SignIn,
    canMatch: [guestOnly],
    loadComponent: () => import('./features/auth/sign-in.page'),
  },
  { path: APP_PATH.SignIn, redirectTo: APP_PATH.Links },
];

/** Any other address (Shelf 06-public "Not found"): the last entry of every route table. */
export const notFoundRoute: Route = {
  path: '**',
  loadComponent: () => import('./features/not-found/not-found.page'),
};
