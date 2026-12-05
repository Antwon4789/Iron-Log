
(() => {
  const URL = 'https://ocrijwpdeuxbblgmytdd.supabase.co';
  const KEY = 'sb_publishable_GEc5m5vuI0-4pFlUqKXDDQ_CN4pmpLf';
  const supabase = window.supabase.createClient(URL, KEY);

  const $ = id => document.getElementById(id);
  const status = message => {
    $('cloudStatus').textContent = message;
  };

  function toBase64(data) {
    const bytes = new Uint8Array(data);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 32768) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    }
    return btoa(binary);
  }

  function fromBase64(value) {
    return Uint8Array.from(atob(value), c => c.charCodeAt(0));
  }

  async function makeKey(password, salt) {
    const material = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveKey']
    );

    return crypto.subtle.deriveKey(
      {name:'PBKDF2', salt, iterations:310000, hash:'SHA-256'},
      material,
      {name:'AES-GCM', length:256},
      false,
      ['encrypt','decrypt']
    );
  }

  async function encrypt(key, data) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(
      {name:'AES-GCM', iv},
      key,
      data
    );
    return {iv:toBase64(iv), data:ciphertext};
  }

  async function getUser() {
    const {data,error} = await supabase.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error('Please sign in first.');
    return data.user;
  }

  async function signUp() {
    const email = $('cloudEmail').value.trim();
    const password = $('cloudAccountPassword').value;

    if (!email || password.length < 6) {
      status('Enter your email and an account password of at least 6 characters.');
      return;
    }

    status('Creating account...');
    const {data,error} = await supabase.auth.signUp({
      email,
      password,
      options:{
        emailRedirectTo:'https://antwon4789.github.io/Iron-Log/'
      }
    });

    status(error ? error.message :
      data.session ? 'Account created. You are signed in.' :
      'Account created. Check your email for the confirmation link.');
  }

  async function signIn() {
    status('Signing in...');
    const {error} = await supabase.auth.signInWithPassword({
      email:$('cloudEmail').value.trim(),
      password:$('cloudAccountPassword').value
    });
    status(error ? error.message : 'Signed in successfully.');
  }

  async function signOut() {
    const {error} = await supabase.auth.signOut();
    status(error ? error.message : 'Signed out.');
  }

  async function backup() {
    try {
      const user = await getUser();
      const password = $('cloudEncryptionPassword').value;

      if (password.length < 12) {
        throw new Error('Your encryption password must be at least 12 characters.');
      }

      status('Encrypting your records and photos...');

      const salt = crypto.getRandomValues(new Uint8Array(16));
      const key = await makeKey(password, salt);
      const photos = [];

      for (const photo of photoItems) {
        const encrypted = await encrypt(key, await photo.blob.arrayBuffer());
        const path = user.id + '/' + photo.id + '.enc';

        const {error} = await supabase.storage
          .from('ironlog-photos')
          .upload(path, encrypted.data, {
            upsert:true,
            contentType:'application/octet-stream'
          });

        if (error) throw error;

        photos.push({
          id:photo.id,
          date:photo.date,
          note:photo.note || '',
          mime:photo.blob.type || 'image/jpeg',
          iv:encrypted.iv,
          path
        });
      }

      const payload = {
        version:1,
        records:db,
        photos
      };

      const encrypted = await encrypt(
        key,
        new TextEncoder().encode(JSON.stringify(payload))
      );

      const envelope = JSON.stringify({
        version:1,
        salt:toBase64(salt),
        iv:encrypted.iv,
        ciphertext:toBase64(encrypted.data)
      });

      const {error} = await supabase
        .from('ironlog_backups')
        .upsert({
          user_id:user.id,
          encrypted_payload:envelope,
          updated_at:new Date().toISOString()
        });

      if (error) throw error;

      status('Encrypted cloud backup completed!');
    } catch (error) {
      status('Backup failed: ' + error.message);
    }
  }

  async function restore() {
    try {
      const user = await getUser();
      const password = $('cloudEncryptionPassword').value;

      if (password.length < 12) {
        throw new Error('Enter your encryption password.');
      }

      status('Looking for your backup...');

      const {data,error} = await supabase
        .from('ironlog_backups')
        .select('encrypted_payload')
        .eq('user_id',user.id)
        .single();

      if (error) throw error;

      const envelope = JSON.parse(data.encrypted_payload);
      const key = await makeKey(password,fromBase64(envelope.salt));

      const clear = await crypto.subtle.decrypt(
        {name:'AES-GCM',iv:fromBase64(envelope.iv)},
        key,
        fromBase64(envelope.ciphertext)
      );

      const payload = JSON.parse(new TextDecoder().decode(clear));

      if (payload.version !== 1 || !payload.records) {
        throw new Error('Unsupported backup format.');
      }

      if (!confirm('Restore this backup? Existing records will be kept.')) return;

      function merge(local,remote) {
        const map = new Map((local || []).map(item => [item.id,item]));
        (remote || []).forEach(item => map.set(item.id,item));
        return [...map.values()];
      }

      db = {
        compounds:merge(db.compounds,payload.records.compounds),
        journal:merge(db.journal,payload.records.journal),
        labs:merge(db.labs,payload.records.labs),
        progress:merge(db.progress,payload.records.progress)
      };

      save();

      const photoDB = await openPhotoDB();

      try {
        for (const photo of payload.photos || []) {
          if (photoItems.some(item => item.id === photo.id)) continue;

          const {data:file,error:downloadError} = await supabase.storage
            .from('ironlog-photos')
            .download(photo.path);

          if (downloadError) throw downloadError;

          const raw = await crypto.subtle.decrypt(
            {name:'AES-GCM',iv:fromBase64(photo.iv)},
            key,
            await file.arrayBuffer()
          );

          const blob = new Blob([raw],{type:photo.mime || 'image/jpeg'});

          await new Promise((resolve,reject) => {
            const tx = photoDB.transaction('photos','readwrite');
            tx.objectStore('photos').put({
              id:photo.id,
              date:photo.date,
              note:photo.note || '',
              blob
            });
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
          });
        }
      } finally {
        photoDB.close();
      }

      await getPhotos();
      status('Restore completed successfully!');
    } catch (error) {
      status('Restore failed: ' + error.message);
    }
  }

  $('cloudSignUp').addEventListener('click',signUp);
  $('cloudSignIn').addEventListener('click',signIn);
  $('cloudSignOut').addEventListener('click',signOut);
  $('cloudBackup').addEventListener('click',backup);
  $('cloudRestore').addEventListener('click',restore);

  supabase.auth.getSession().then(({data}) => {
    status(data.session ? 'Signed in.' : 'Not signed in.');
  });
})();
