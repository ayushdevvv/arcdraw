import { useEffect, useRef, useState } from "react";
import Home from "./pages/Home.jsx";
import Workspace from "./pages/Workspace.jsx";
import EcosystemHub from "./pages/EcosystemHub.jsx";
import DeveloperPortal from "./pages/DeveloperPortal.jsx";
import RoomEditor from "./features/rooms/RoomEditor.jsx";
import AccountGateModal from "./components/AccountGateModal.jsx";
import AuthPage from "./features/auth/AuthPage.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import { useGuestSession } from "./hooks/useGuestSession.js";
import { useAccountGate } from "./hooks/useAccountGate.js";
import { useHashRoute } from "./app/useHashRoute.js";
import { requireAccountForAction } from "./guest/accountGate.js";
import { toast } from "./components/toast/toastStore.js";
import { readOAuthPending, clearOAuthPending } from "./services/authService.js";
import { useRoomJoinRequests } from "./realtime/useRoomJoinRequests.js";
import JoinRequestDialog from "./components/JoinRequestDialog.jsx";
import { PageLoader } from "./components/Spinner.jsx";

const POST_AUTH_ROUTE_KEY = "arcdraw:post-auth-route";

export default function App() {
  const { route, navigate } = useHashRoute();
  const { session, start } = useGuestSession();
  const { user, isAuthenticated, isLoading, signOut, refreshUser } = useAuth();
  const oauthHandled = useRef(false);
  const { pendingAction, dismiss } = useAccountGate();
  const [joinInboxOpen, setJoinInboxOpen] = useState(false);
  const joinInbox = useRoomJoinRequests(isAuthenticated ? user : null);

  const shareMatch = route.match(/^\/share\/([^/]+)$/);
  const roomMatch = route.match(/^\/room\/([^/]+)$/);
  const legacyBoardMatch = route.match(/^\/board\/([^/]+)$/);
  const boardMatch = roomMatch || legacyBoardMatch;
  const projectSectionMatch = route.match(/^\/project\/(tasks|channels|teams|integrations|boards|docs|chat)$/);
  const isProjectRoute = route === "/project" || Boolean(projectSectionMatch);

  useEffect(() => {
    if ((route === "/workspace" || isProjectRoute || boardMatch || shareMatch) && !session) start();
  }, [route, isProjectRoute, session, start]);

  // OAuth providers return to the application root. Restore the route that prompted sign-in.
  // This also catches the case where the redirect never reached the app at all
  // (no query string, still signed out) and tells the user instead of silently
  // showing the home page.
  useEffect(() => {
    if (isLoading || oauthHandled.current) return;

    const params = new URLSearchParams(window.location.search);
    const failedProvider = params.get("authError");
    const returnedProvider = params.get("signedIn");
    const pending = readOAuthPending();
    if (!failedProvider && !returnedProvider && !pending) return;

    oauthHandled.current = true;
    clearOAuthPending();

    if (failedProvider) {
      navigate("/auth/login");
      return;
    }

    function finishSignIn(provider) {
      toast.success(provider === "google" ? "Signed in with Google." : provider === "github" ? "Signed in with GitHub." : "Signed in successfully.");
      const target = sessionStorage.getItem(POST_AUTH_ROUTE_KEY) || "/workspace";
      sessionStorage.removeItem(POST_AUTH_ROUTE_KEY);
      window.history.replaceState({}, "", `${window.location.pathname}${window.location.hash}`);
      navigate(target);
    }

    function failSignIn() {
      window.history.replaceState({}, "", `${window.location.pathname}${window.location.hash}`);
      toast.error("Sign in did not complete. Please try again.");
      navigate("/auth/login");
    }

    const provider = returnedProvider || (pending && pending.provider) || "";

    if (isAuthenticated) {
      if (returnedProvider) finishSignIn(provider);
      return;
    }

    if (!returnedProvider) {
      // We left for a provider but came back without the sign in marker.
      failSignIn();
      return;
    }

    // The provider said yes but the first account check came back signed out.
    // Ask again a few times before giving up, in case the server was waking up.
    async function retryAccountCheck() {
      for (let attempt = 1; attempt <= 4; attempt += 1) {
        await new Promise(function (resolve) { window.setTimeout(resolve, attempt * 700); });
        const nextUser = await refreshUser();
        if (nextUser) {
          finishSignIn(provider);
          return;
        }
      }
      failSignIn();
    }
    retryAccountCheck();
  }, [isLoading, isAuthenticated, navigate, refreshUser]);

  const openWorkspace = () => {
    start();
    navigate("/workspace");
  };
  const openDeveloper = () => navigate("/developer");

  const openBoard = (id) => navigate(`/room/${encodeURIComponent(id)}`);
  const backToWorkspace = () => navigate("/workspace");
  const openAuth = (returnTo = "/workspace") => {
    sessionStorage.setItem(POST_AUTH_ROUTE_KEY, returnTo);
    navigate("/auth/login");
  };

  let content;
  if (shareMatch) {
    content = session ? (
      <RoomEditor guestId={session.guestId} shareToken={decodeURIComponent(shareMatch[1])} onBack={backToWorkspace} onAccountRequired={(action) => requireAccountForAction(isAuthenticated, action)} onSignIn={() => openAuth(route)} user={user} isAuthenticated={isAuthenticated} joinRequestCount={joinInbox.requests.length} onOpenJoinRequests={() => setJoinInboxOpen(true)} onNavigate={navigate} />
    ) : <div className="editor-loading">Opening shared room…</div>;
  } else if (route.startsWith("/auth/")) {
    content = <AuthPage route={route} navigate={navigate} onGuest={openWorkspace} redirectTo={sessionStorage.getItem(POST_AUTH_ROUTE_KEY) || "/workspace"} />;
  } else if (boardMatch) {
    content = session ? (
      <RoomEditor
        guestId={session.guestId}
        boardId={decodeURIComponent(boardMatch[1])}
        onBack={backToWorkspace}
        onAccountRequired={(action) => { if (!isAuthenticated) openAuth(route); }}
        onSignIn={() => openAuth(route)}
        user={user}
        isAuthenticated={isAuthenticated}
        joinRequestCount={joinInbox.requests.length}
        joinRequests={joinInbox.requests}
        resolvingJoinId={joinInbox.resolvingId}
        onResolveJoinRequest={joinInbox.resolve}
        onOpenJoinRequests={() => setJoinInboxOpen(true)}
        onNavigate={navigate}
      />
    ) : <div className="editor-loading">Opening your room…</div>;
  } else if (route === "/developer" || route.startsWith("/developer/")) {
    content = <DeveloperPortal route={route} navigate={navigate} onBack={() => navigate("/")} onSignIn={() => openAuth(route)} user={user} isAuthenticated={isAuthenticated} />;
  } else if (isProjectRoute) {
    content = isLoading ? <PageLoader label="Checking your workspace session…" /> : session ? (
      <EcosystemHub
        user={user || { id: "local-guest", name: "You", email: "", avatarUrl: null }}
        guestId={session.guestId}
        localMode={!isAuthenticated}
        initialTab={projectSectionMatch?.[1] || "overview"}
        onBackWorkspace={() => navigate("/workspace")}
        onOpenBoard={openBoard}
        onOpenDeveloper={openDeveloper}
        onSignIn={() => openAuth(route)}
      />
    ) : <PageLoader label="Opening your local workspace…" />;
  } else if (route === "/workspace") {
    content = session ? (
      <Workspace
        guestId={session.guestId}
        onOpenBoard={openBoard}
        onBackHome={() => navigate("/workspace")}
        onSignIn={() => openAuth("/workspace")}
        onSignOut={signOut}
        user={user}
        joinRequestCount={joinInbox.requests.length}
        onOpenJoinRequests={() => setJoinInboxOpen(true)}
        onOpenProjects={() => navigate("/project")}
      />
    ) : <div className="editor-loading">Opening your workspace…</div>;
  } else {
    content = <Home onContinue={openWorkspace} onSignIn={() => openAuth("/workspace")} onDeveloper={openDeveloper} onProjects={() => navigate("/project")} hasGuestSession={Boolean(session)} user={user} />;
  }

  return (
    <>
      {content}
      <AccountGateModal action={pendingAction} onClose={dismiss} onSignIn={() => { dismiss(); openAuth(route); }} isAuthenticated={isAuthenticated} />
      <JoinRequestDialog
        open={joinInboxOpen}
        onClose={() => setJoinInboxOpen(false)}
        requests={joinInbox.requests}
        loading={joinInbox.loading}
        error={joinInbox.error}
        resolvingId={joinInbox.resolvingId}
        onRefresh={joinInbox.refresh}
        onResolve={joinInbox.resolve}
      />
    </>
  );
}
