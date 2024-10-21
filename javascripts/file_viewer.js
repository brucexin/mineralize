
import mhtml2html from './mhtml2html.js';

document.addEventListener('DOMContentLoaded', function() {
  const paths = window.location.pathname.split('/');
  console.log('DOMContentLoaded ', paths);

  if (paths.length >= 2 && paths[1] === 'attachments') {
    const nodes = document.querySelectorAll('.icon-download');
    console.log('DOMContentLoaded install click hook for attachments', window.location.pathname, nodes.length);
    nodes.forEach(el => {
      if(el.hasAttribute('href')) {
        const url = el.getAttribute('href');
        if(url.endsWith('.mhtml')) {
          el.setAttribute('href', 'javascript:void(0)');
          el.addEventListener('click', function() {
            viewMHTML(url);
          });
          console.log('hooked mhtml click event ', url);
        }
      }
    });

  }
});

// .attachments_fields input.filename {height:1.8em;}
// .attachments_fields .ajax-waiting input.filename {background:url(../images/hourglass.png) no-repeat 0px 50%;}
// .attachments_fields .ajax-loading input.filename {background:url(../images/loading.gif) no-repeat 0px 50%;}
// .attachments_fields div.ui-progressbar { width: 100px; height:14px; margin: 2px 0 -5px 8px; display: inline-block; }

// function showProgressbar(filename) {
//   const dialog = document.createElement('div');
//   dialog.innerHTML = ```<div class="mineralize-dialog">
//     <div class="attachments_fields">
//       <input class="filename" readonly>${filename}</span>
//       <div class="ajax-waiting"></div>
//     </div>
//     <div class="progressbar">
//       <progress id="mineralize_file_progress" value="0" max="100"></progress>
//     </div>
//   </div>```;
//   document.body.appendChild(dialog);
//   // progressbar.id = 'mineralize-progressbar';
//   // progressbar.classList.add('ui-progressbar');
//   // progressbar.innerHTML =
// }
const STATE_INIT = 0;
const STATE_LOADING = 1;
let _state = STATE_INIT;
function viewMHTML(url) {
  if(_state === STATE_LOADING) {
    return;
  }
  console.log('viewMHTML', url);
  _state = STATE_LOADING;
  fetch(url)
    .then(response => response.text())
    .then(text => {
      console.log('mhtml content', text);
      renderMHTML(text);
      _state = STATE_INIT;
    })
    .catch(error => {
      _state = STATE_INIT;
      console.error('Error:', error);
    });
}

function renderMHTML(content) {
  const mhtmlObj = mhtml2html.convert(content);
  console.log(`mhtmlObj`, mhtmlObj);
  const dom = mhtmlObj.window.document;
  // Assuming 'dom' is your HTML DOM object
  const links = dom.querySelectorAll('link');

  // Convert NodeList to an array (optional)
  for (let link of links) {
      console.log(link.href);
      if(link.rel === 'dns-prefetch') {
          console.log('remove dns-prefetch ', link.href);
          link.remove();
      }
  }
  // const linkArray = Array.from(dom.querySelectorAll('link'));
  const serializer = new XMLSerializer();
  const htmlString = serializer.serializeToString(dom);

  // renderEmail({'html':htmlString});


  // Log all link elements
  // console.log('check linkArray');
  // linkArray.forEach(link => {
  //     console.log(link);
  // });

  const iframe = document.createElement('iframe');
  // iframe.src = 'data:text/html;charset=utf-8,' + encodeURI(htmlString);

  iframe.setAttribute('srcdoc', htmlString);
  iframe.style.width = '100vw';
  iframe.style.height = 'auto'; // Set height to auto to measure its content height

  // iframe.style.height = '500px';
  // iframe.style.border = 'none';
  iframe.classList.add('filecontent');
  renderContentInNoPreview(iframe);
}

function renderContentInNoPreview(contentElement) {
  let nodata = document.querySelector('.nodata');
  if(nodata) {
    nodata.remove();
  }
  let pagination = document.querySelector('.pagination');
  if(pagination) {
    pagination.remove();
  }
 
  let container = document.querySelector('.filecontent-container');
  container.appendChild(contentElement);
  contentElement.onload = function() {
    const iframeDocument = contentElement.contentDocument || contentElement.contentWindow.document;
    const iframeBody = iframeDocument.body;
    const iframeWidth = iframeBody.scrollWidth;
    const iframeHeight = iframeBody.scrollHeight;

    console.log('Iframe width:', iframeWidth);
    console.log('Iframe height:', iframeHeight);
    container.style.height = `${iframeHeight}px`;
    contentElement.style.height = `${iframeHeight}px`;
  }
  

}

