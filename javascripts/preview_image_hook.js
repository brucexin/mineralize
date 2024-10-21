document.addEventListener('DOMContentLoaded', function() {
    // console.log('DOMContentLoaded ', window.location.pathname);
    // console.log('preview image zoom and clickable');

    let paths = window.location.pathname.split('/');
    // console.log('paths', paths);

    // wiki_show_pattern = /projects/\d+/\/wiki$/;
    // match /project/<project_id>/wiki
    if (paths.length >= 3 && paths[1] === 'projects' && paths[3] === 'wiki') {
        previewImageHook(paths.slice(4));
    }
    
});

function previewImageHook(paths) {
    console.log('previewImageHook', paths);

    let targetNode = null;
    if(paths[paths.length-1] === 'edit') {
        // Select the target node to observe
        targetNode = document.querySelector('.jstEditor'); // Change this to the specific part of the DOM you want to observe

        if (!targetNode) {
            console.log('.jstEditor not found in edit model, maybe error!');
            return;
        }
        observeEditor(targetNode);
    } else {
        // Select the target node to observe
        targetNode = document.querySelector('div.wiki'); // Change this to the specific part of the DOM you want to observe
        if (!targetNode) {
            console.log('.wiki not found in edit model, maybe error!');
            return;
        }
        console.log('img elements in wiki page ', targetNode.querySelectorAll('img'));
    }
    hookImage(targetNode);
 
}

function imgOnClick(evt) {
    const hookcls = 'full-width';
    let img = evt.target;
    img.classList.contains(hookcls) ? 
                img.classList.remove(hookcls) : // click again to remove zoom out
                img.classList.add(hookcls); // click to zoom in
}

function hookImage(rootNode) {
    rootNode.querySelectorAll('img:not(.thumbnail > img)').forEach(img => {
        if (img['_mineralize_preview_hooked']) {
            return;
        }
        img.addEventListener('click', imgOnClick);
        img['_mineralize_preview_hooked'] = true;
    });
}

function unhookImage(img) {
    if (img['_mineralize_preview_hooked']) {
        img.removeEventListener('click', imgOnClick);
        img['_mineralize_preview_hooked'] = false;
    }
}

function unhookSubImages(rootNode) {
    rootNode.querySelectorAll('img').forEach(img => {
        unhookImage(img);
    });
}

function observeEditor(wikiEditor) {
    // Options for the observer (which mutations to observe)
    const config = { attributes: true, childList: true, subtree: true };

    // Callback function to execute when mutations are observed
    const callback = (mutationsList, observer) => {
        for (let mutation of mutationsList) {
            if (mutation.type === 'childList') {
                hookImage(mutation.target);
                mutation.removedNodes.forEach(node => {
                    if(node.tagName === 'IMG') {
                        unhookImage(node);
                    } else if(node instanceof Element) {
                        unhookSubImages(node);
                    }
                });
            } 
        }
    };

    // Create an observer instance linked to the callback function
    const observer = new MutationObserver(callback);

    // Start observing the target node for configured mutations
    observer.observe(wikiEditor, config);

    // Disconnect the observer when the page is about to be unloaded
    window.addEventListener('beforeunload', function() {
        observer.disconnect();
        console.log('MutationObserver disconnected');
    });
}