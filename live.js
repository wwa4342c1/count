'use strict';

async function connectFirebase(config) {
  const cdn = 'https://www.gstatic.com/firebasejs/11.10.0/';
  const [app, auth, db] = await Promise.all(['app','auth','database'].map(
    name => import(cdn + 'firebase-' + name + '.js')
  ));
  const client = app.initializeApp(config);
  // Give each tab its own identity, even when testing a viewer on the host's device.
  const login = auth.initializeAuth(client, {persistence: auth.inMemoryPersistence});
  const {user} = await auth.signInAnonymously(login);
  return {db, store: db.getDatabase(client), uid: user.uid};
}

function setupLive(read, display) {
  const url = new URL(location.href);
  const room = url.searchParams.get('room');
  const watching = room !== null;
  const start = byId('startLive'), end = byId('endLive'), copy = byId('copyLink');
  const link = byId('shareUrl'), leave = byId('leaveLive'), audience = byId('audience');
  const status = message => { byId('liveStatus').textContent = message; };
  let connection, active;
  function stop(message) {
    const previous = active;
    active = null;
    previous?.cleanup.forEach(unsubscribe => unsubscribe());
    // Closing this dedicated connection triggers the server's onDisconnect removal.
    if (previous?.firebase) previous.firebase.db.goOffline(previous.firebase.store);
    start.hidden = watching;
    end.hidden = link.hidden = copy.hidden = audience.hidden = true;
    link.value = '';
    byId('shoe').hidden = watching;
    status(message);
  }
  end.onclick = async () => {
    const session = active;
    if (session?.remove) {
      session.publish = null;
      end.disabled = true;
      try {
        await Promise.race([session.remove(), new Promise(resolve => setTimeout(resolve, 2500))]);
      } catch { /* Disconnect cleanup is the fallback. */ }
      end.disabled = false;
    }
    if (active === session) stop('Sharing stopped · Private shoe');
  };
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link.value);
      copy.textContent = 'Copied';
      setTimeout(() => { copy.textContent = 'Copy link'; }, 1800);
    } catch {
      link.select();
      status('Copy the selected link');
    }
  };
  async function begin() {
    const config = window.firebaseConfig;
    if (!config?.databaseURL || !config.apiKey || !config.projectId || !config.appId)
      return stop('Live sharing needs Firebase settings in firebase-config.js.');
    if (location.protocol === 'file:')
      return stop('Open the hosted website to share live.');
    const session = active = {cleanup: []};
    start.hidden = true;
    end.hidden = watching;
    status('Connecting…');
    const fail = error => {
      if (active !== session) return;
      console.error('ShoeCount live sharing', error);
      stop('Could not share. Check your connection, Firebase settings, anonymous sign-in and rules.');
    };
    try {
      connection ??= connectFirebase(config).catch(error => { connection = null; throw error; });
      const firebase = await connection;
      if (active !== session) return;
      session.firebase = firebase;
      const {db, store, uid} = firebase;
      db.goOnline(store);
      const id = room ?? Array.from(crypto.getRandomValues(new Uint8Array(16)),
        byte => byte.toString(16).padStart(2, '0')).join('');
      const base = 'rooms/' + (watching ? url.searchParams.get('host') : uid) + '/' + id;
      const state = db.ref(store, base + '/state');
      const presence = db.ref(store, base + '/viewers/' + uid);
      let online = false, registered = false, available = false, revision = 0;
      const listen = (ref, handler) => session.cleanup.push(db.onValue(ref, snapshot => {
        if (active === session) handler(snapshot);
      }, fail));
      function join() {
        if (!online || !available || registered) return;
        registered = true;
        db.onDisconnect(presence).remove().then(() => {
          if (active === session && registered) return db.set(presence, true);
        }).catch(() => { registered = false; }); // A room may close while joining.
      }
      if (watching) {
        listen(state, snapshot => {
          available = snapshot.exists() && display(snapshot.val());
          byId('shoe').hidden = !available;
          if (!available) {
            registered = false;
            status('Session ended or unavailable.');
          } else {
            status(online ? 'Live · View only' : 'Reconnecting · Showing last update');
            join();
          }
        });
      } else {
        url.searchParams.set('host', uid);
        url.searchParams.set('room', id);
        link.value = url.href;
        listen(db.ref(store, base + '/viewers'), snapshot => {
          const count = snapshot.size;
          audience.textContent = count + (count === 1 ? ' viewer' : ' viewers');
        });
        session.publish = async () => {
          if (!registered || !online) return;
          const current = ++revision;
          try {
            await db.set(state, read());
            if (active !== session || !online || current !== revision) return;
            status('Live · Keep this tab open');
            link.hidden = copy.hidden = audience.hidden = false;
          } catch (error) { fail(error); }
        };
      }
      listen(db.ref(store, '.info/connected'), snapshot => {
        online = snapshot.val() === true;
        registered = false;
        if (!online) {
          status(available ? 'Reconnecting · Showing last update' : 'Waiting for connection…');
        } else if (watching) {
          if (available) status('Live · View only');
          join();
        } else {
          db.onDisconnect(db.ref(store, base)).remove().then(() => {
            if (active !== session || !online) return;
            registered = true;
            session.remove = () => db.remove(db.ref(store, base));
            session.publish?.();
          }).catch(fail);
        }
      });
    } catch (error) { fail(error); }
  }
  start.onclick = begin;
  if (watching) {
    start.hidden = byId('shoe').hidden = true;
    leave.hidden = false;
    leave.href = location.pathname;
    if (/^[a-f0-9]{32}$/.test(room) && /^[a-zA-Z0-9_-]{1,128}$/.test(url.searchParams.get('host') || '')) begin();
    else status('Invalid viewer link.');
  }
  return () => active?.publish?.();
}
