document.addEventListener('DOMContentLoaded', async function() {
  let paths = window.location.pathname.split('/');
  // console.log('paths', paths);

  // wiki_show_pattern = /projects/\d+/\/wiki$/;
  // match /project/<project_id>/wiki
  if (paths.length >= 3 && paths[1] === 'projects' && paths[3] === 'wiki' && paths[5] === 'edit') {
    console.log('enable draft for wiki edit');  
    enableDraft(paths[2], paths[4]);
  }
  
});

async function enableDraft(projectId, wikiPage) {
  const saveInterval = 1000; // 1s
  const draftName = `draft-${projectId}-${wikiPage}`;
  let draft = localStorage.getItem(draftName);
  const editor = document.querySelector('.wiki-edit');
  if (!editor) {
    console.log('editor .wiki-edit not found');
    return;
  }
  if(draft !== null) {
    draft = JSON.parse(draft);
    const timestamp = draft.timestamp;
    draft = decode(draft.content);
    if(isModified(draft, editor.value)) {
      await askRestoreDraft(draft, timestamp);
    } else {
      console.log('Draft has been submitted, discard it');
      localStorage.removeItem(draftName);
    }
  }

  let dirty = false;
  editor.addEventListener('input', (e) => {
    console.log('input event');
    dirty = true;
  });

  const msgElement = document.createElement('div');
  msgElement.innerHTML = '<p class="draft-message">Draft will be saved every 1s</p>';
  editor.parentElement.appendChild(msgElement);
  const msgTextEl = msgElement.getElementsByTagName('p')[0];
  setInterval(() => {
    if(dirty) {
      const content = editor.value;
      if(isModified(draft, content)) {
        const timestamp = new Date().toLocaleString();
        createDraft(content, draftName, timestamp);
        draft = content;
        msgTextEl.textContent = `Draft has been saved at browser cache, the last save time is ${timestamp}`;
        console.log('auto save draft at ', timestamp);
      }
      dirty = false;
    }
  }, saveInterval);

  const form = document.querySelector('#wiki_form');
  form.addEventListener('submit', function(e) {
    console.log('submit form, discard draft ', draftName);
    localStorage.removeItem(draftName);
  });


}

function encode(str) {
  const utf8Bytes = new TextEncoder().encode(str);
  const base64String = btoa(String.fromCharCode(...utf8Bytes));
  return base64String;
}

function decode(base64String) {
  const utf8Bytes = new Uint8Array(atob(base64String).split('').map(c => c.charCodeAt(0)));
  const str = new TextDecoder().decode(utf8Bytes);
  return str;
}

function createDraft(content, draftName, timestamp) {
  const draft = {
    content: encode(content),
    timestamp: timestamp
  };
  console.log('createDraft', JSON.stringify(draft), content, timestamp);
  localStorage.setItem(draftName, JSON.stringify(draft));
}

async function askRestoreDraft(draft, timestamp) {
  const elId = 'restore-draft-dialog';
  const el = document.getElementById('ajax-modal');
  // because alwyas update new innerHTML, so we don't need to remove old content,
  // and we don't need to remove old event listener
  el.innerHTML = `<div class="box">
  <p>You have unsaved draft that was writted on ${timestamp}, do you want to restore it?</p>
  <p>The draft will be discard when Save to server, or be overlapped when editing.</p>
  <textarea class="wiki-edit" cols="50" rows="25" readonly>${draft}</textarea>
</div>
<p class="buttons">
  <button type="Submit">Restore</button>
  <a href="#">Discard</a>
</p>`;
  
  let resolveFunc = null;
  // let rejectFunc = null;
  let promise = new Promise((resolve, reject) => {
    console.log('askRestoreDraft showModal promise entry');
    resolveFunc = resolve;
    // rejectFunc = reject;
  });
  const save = el.getElementsByTagName('button')[0];
  const cancel = el.getElementsByTagName('a')[0];
  save.addEventListener('click', function(e) {
    e.preventDefault();
    console.log('restore draft');
    const editor = document.querySelector('.wiki-edit');
    editor.value = draft;
    hideModal(this);
    resolveFunc();
  });
  cancel.addEventListener('click', function(e) {
    e.preventDefault();
    console.log('discard draft');
    hideModal(this);
    resolveFunc();
  });
  // console.log('askRestoreDraft showModal');
  showModal('ajax-modal', '60vw', 'Restore draft');
  console.log('askRestoreDraft showModal run');
  return promise;
}

function isModified(origin, current) {
  return origin !== current;
}