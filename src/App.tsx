import { useCallback, useEffect } from 'react';
import { BidiText } from './components/BidiText';
import { Shell } from './components/Shell';
import { Ltr } from './components/ui';
import { isOpenAccess, useAccess } from './hooks/useAccess';
import { useContentBundle } from './hooks/useContentBundle';
import { useOnline } from './hooks/useOnline';
import { useRoute } from './lib/router';
import { readLocal } from './lib/storage';
import { AccessScreen } from './screens/AccessScreen';
import { FaultCardScreen } from './screens/FaultCardScreen';
import { FaultListScreen } from './screens/FaultListScreen';
import { HomeScreen } from './screens/HomeScreen';
import { AskScreen } from './screens/AskScreen';
import { ProcedureScreen } from './screens/ProcedureScreen';
import { HowtoScreen, SettingsScreen } from './screens/OtherScreens';

export default function App() {
  const online = useOnline();
  const { state: access, submit, signOut, markExpired, renew, connect } = useAccess();
  const route = useRoute();

  useEffect(() => {
    document.documentElement.classList.toggle('hc', readLocal('uv.highContrast') === '1');
  }, []);

  // open entry: a refused token just gets a new one; with the team code back, the code screen returns
  const onAuthLost = useCallback(() => (isOpenAccess() ? void connect() : signOut()), [signOut, connect]);
  const token = access.status === 'granted' ? access.token : null;
  const content = useContentBundle(token, online, onAuthLost, markExpired);

  // open entry: an expired token is renewed by itself when there is network
  const expired = access.status === 'granted' && access.expired;
  useEffect(() => {
    if (expired && online && isOpenAccess()) void renew('');
  }, [expired, online, renew]);

  if (access.status !== 'granted') {
    return (
      <AccessScreen
        error={access.status === 'needs_code' ? access.error : undefined}
        checking={access.status === 'checking'}
        onSubmit={(code, name) => submit(code, name, online)}
        mode={access.status === 'checking' ? 'connecting' : access.retry ? 'retry' : 'code'}
        onRetry={() => void connect()}
      />
    );
  }

  if (content.status === 'loading') {
    return (
      <Shell title="UV RZ104" online={online} isDemo={false}>
        <p className="text-quiet">טוען תוכן…</p>
      </Shell>
    );
  }

  if (content.status === 'error') {
    return (
      <Shell title="UV RZ104" online={online} isDemo={false}>
        <p role="alert" className="row-iso rounded-lg border border-danger/50 bg-danger/10 p-4 text-danger">
          {content.message}
        </p>
      </Shell>
    );
  }

  const { bundle, staleNote } = content;
  const common = { online, isDemo: bundle.isDemo, staleNote };
  const authToken = access.token;

  switch (route.name) {
    case 'faults':
      return (
        <Shell title="יש תקלה" showBack {...common}>
          <FaultListScreen codes={bundle.eventCodes} token={authToken} online={online} />
        </Shell>
      );
    case 'fault': {
      const code = route.key.startsWith('event:') ? Number(route.key.slice(6)) : NaN;
      const ec = bundle.eventCodes.find((c) => c.code === code);
      const treeKey = ec?.treeKey ?? route.key;
      const tree = bundle.faultTrees.find((t) => t.key === treeKey);
      return (
        <Shell
          title={
            <span className="row-iso">
              {ec ? (
                <>
                  <Ltr className="font-mono">{ec.code}</Ltr> · {tree?.titleHe ?? ec.nameHe}
                </>
              ) : (
                (tree?.titleHe ?? 'כרטיס תקלה')
              )}
            </span>
          }
          showBack
          {...common}
        >
          <FaultCardScreen key={route.key} tree={tree} documents={bundle.documents} eventCode={ec} figures={bundle.figures} />
        </Shell>
      );
    }
    case 'howto':
      return (
        <Shell title="איך עושים" showBack {...common}>
          <HowtoScreen procedures={bundle.procedures} unit={bundle.unit} />
        </Shell>
      );
    case 'proc': {
      const procedure = bundle.procedures.find((p) => p.key === route.key);
      return (
        <Shell title={procedure ? <BidiText text={procedure.titleHe} /> : 'נוהל'} showBack {...common}>
          <ProcedureScreen key={route.key} procedure={procedure} documents={bundle.documents} siteValues={bundle.siteValues} unit={bundle.unit} figures={bundle.figures} />
        </Shell>
      );
    }
    case 'ask':
      return (
        <Shell title="שאלה" showBack {...common}>
          <AskScreen key={`${route.q}|${route.chat}`} q={route.q} online={online} token={authToken} documents={bundle.documents} bundle={bundle} inputType={route.voice ? 'voice' : 'text'} chat={route.chat} />
        </Shell>
      );
    case 'settings':
      return (
        <Shell title="הגדרות" showBack {...common}>
          <SettingsScreen userName={access.userName} token={authToken} expired={access.expired} online={online} onRenew={renew} onSignOut={signOut} contentVersion={content.status === 'ready' ? content.bundle.version : undefined} figures={content.status === 'ready' ? content.bundle.figures : undefined} />
        </Shell>
      );
    default:
      return (
        <Shell title={<Ltr>UV RZ104</Ltr>} {...common}>
          <HomeScreen unit={bundle.unit} online={online} token={authToken} codes={bundle.eventCodes} />
        </Shell>
      );
  }
}
