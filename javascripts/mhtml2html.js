/**
 * mhtml2html
 *
 * @Author : Mayank Sindwani
 * @Date   : 2016-09-05
 * @Description : Converts mhtml to html.
 *
 * Licensed under the MIT License
 * Copyright(c) 2016 Mayank Sindwani
 **/

import QPDecoder from "../lib/postal-mime/src/qp-decoder.js";

class QuotedPrintable {
    static qp = new QPDecoder();
    static decode(str) {
        QuotedPrintable.qp.decodeChunks(str);
        const textDecoder = new TextDecoder('utf-8');
        let result = "";
        for (let i = 0; i < QuotedPrintable.qp.chunks.length; i++) {
            if (typeof QuotedPrintable.qp.chunks[i] === 'string') {
                result += QuotedPrintable.qp.chunks[i];
            } else {
                result += textDecoder.decode(QuotedPrintable.qp.chunks[i]);
            }
        }
        // let result = QuotedPrintable.qp.chunks.join('');
        QuotedPrintable.qp.chunks = [];
        return result;
    };
}

class Base64 {
    static encode(str) {
        return btoa(unescape(encodeURIComponent(str)));
    }
}
// Asserts a condition.
function assert(condition, error) {
    if (!condition) {
        throw new Error(error);
    }
    return true;
}

// Default DOM parser (browser only).
function defaultDOMParser(asset) {
    assert(typeof DOMParser !== 'undefined', 'No DOM parser available');
    return {
        window: {
            document: new DOMParser().parseFromString(asset, "text/html")
        }
    };
}

// Returns an absolute url from base and relative paths.
function absoluteURL(base, relative) {
    if (relative.indexOf('http://') === 0 || relative.indexOf('https://') === 0) {
        return relative;
    }

    const stack = base.split('/');
    const parts = relative.split('/');

    stack.pop();

    for (let i = 0; i < parts.length; i++) {
        if (parts[i] == ".") {
            continue;
        } else if (parts[i] == "..") {
            stack.pop();
        } else {
            stack.push(parts[i]);
        }
    }

    return stack.join('/');
}

// Replace asset references with the corresponding data.
function replaceReferences(media, base, asset) {
    const CSS_URL_RULE = 'url(';
    let reference, i;

    for (i = 0; (i = asset.indexOf(CSS_URL_RULE, i)) > 0; i += reference.length) {
        i += CSS_URL_RULE.length;
        let endPos = asset.indexOf(')', i);
        assert(endPos > 0, "URL rule is not properly formatted");
        reference = asset.substring(i, endPos);
        assert(reference[0] == reference.slice(-1) && (reference[0] == "'" || reference[0] == '"'), "URL rule is not properly formatted");
        reference = reference.slice(1, -1);
        console.log(`found image ref in css ${reference}, asset id ${asset.location}`);
        console.log('ref check condition ', reference.length,
            reference.startsWith('data:'), 
            reference.indexOf('http://'), reference.indexOf('https://'),
            reference[0] == '/');
        // Get the absolute path of the referenced asset.
        let path = '';
        if(reference.startsWith('data:')) {
            continue;
        } else if(reference.indexOf('http://') === 0 || reference.indexOf('https://') === 0) {
            path = reference;
        } else if(reference.startsWith('//')) {
            let schema = base.split('//')[0];
            path = `${schema}${reference}`;
        } else if(reference[0] == '/') {
            let urlObj = new URL(base);
            path = `${urlObj.origin}${reference}`;
        } else {
            path = absoluteURL(base, reference);
        }
        // const path = absoluteURL(base, reference.replace(/(\"|\')/g,''));
        console.log('found image full path', path, media[path]);
        if (media[path] != null) {
            if (media[path].type === 'text/css') {
                media[path].data = replaceReferences(media, base, media[path].data);
            }
            // Replace the reference with an encoded version of the resource.
            try {
                const embeddedAsset = `'data:${media[path].type};base64,${(
                    media[path].encoding === 'base64' ?
                        media[path].data :
                        Base64.encode(media[path].data)
                )}'`;
                asset = `${asset.substring(0, i)}${embeddedAsset}${asset.substring(endPos)}`;
                // console.log(`replaced asset ${asset}`);
            } catch(e) {
                console.warn(e);
            }
        }
    }
    return asset;
}

// Function to replace image references in CSS with inline image data
// function replaceImageReferencesInCSS(cssText, media) {
//     return cssText.replace(/url\((['"]?)(.*?)\1\)/g, (match, p1, p2) => {
//         if (media[p2] && media[p2].type.includes('image')) {
//             return `url(${media[p2].data})`;
//         }
//         return match;
//     });
// }

// Converts the provided asset to a data URI based on the encoding.
function convertAssetToDataURI(asset) {
    switch(asset.encoding) {
        case 'quoted-printable': {
            if(asset.type.includes('image')) { // svg use quoted-printable but embed need base64
                // let data = escape(QuotedPrintable.decode(asset.data));
                // console.log(`asset ${asset.location} data `, data);
                let b64 = Base64.encode(asset.data);
                return `data:${asset.type};base64,${b64}`;
            } else {
                return `data:${asset.type};utf8,${escape(QuotedPrintable.decode(asset.data))}`;
            }
        };
        case 'base64':
            return `data:${asset.type};base64,${asset.data}`;
        default:
            return `data:${asset.type};base64,${Base64.encode(asset.data)}`;
    }
}

// Main module.
const mhtml2html = {

    /**
     * Parse
     *
     * Description: Returns an object representing the mhtml and its resources.
     * @param {mhtml} // The mhtml string.
     * @param {options.htmlOnly} // A flag to determine which parsed object to return.
     * @param {options.parseDOM} // The callback to parse an HTML string.
     * @returns an html document without resources if htmlOnly === true; an MHTML parsed object otherwise.
     */
    parse: (mhtml, { htmlOnly = false, parseDOM  = defaultDOMParser } = {}) => {
        const MHTML_FSM = {
            MHTML_HEADERS : 0,
            MTHML_CONTENT : 1,
            MHTML_DATA    : 2,
            MHTML_END     : 3
        };

        let asset, headers, content, media, frames;  // Record-keeping.
        let location, encoding, type, id;            // Content properties.
        let state, key, next, index, i, l;           // States.
        let boundary;                                // Boundaries.

        headers = { };
        content = { };
        media   = { };
        frames  = { };

        // Initial state and index.
        state = MHTML_FSM.MHTML_HEADERS;
        i = l = 0;

        // Discards characters until a non-whitespace character is encountered.
        function trim() {
            while (assert(i < mhtml.length - 1, 'Unexpected EOF') && /\s/.test(mhtml[i])) {
                if (mhtml[++i] == '\n') { l++; }
            }
        }

        // Returns the next line from the index.
        function getLine(encoding, boundary='\n') {
            assert(i >= 0, `Invalid string index {${i}}, may be data corruption; Line ${l}`);
            const j = i;

            // Wait until a newline character is encountered or when we exceed the str length.
            while (mhtml[i] !== '\n' && assert(i++ < mhtml.length - 1, 'Unexpected EOF'));
            i++; l++;
            let line = mhtml.substring(j, i);  

            // i = mhtml.indexOf(boundary, i);
            // assert(i >= 0, `Invalid string index {${i}} result when found boundary, may be data corruption; Line ${l}`);
            // let line = mhtml.substring(j, i);   
            // l += line.split('\n').length;     
            // i += boundary.length;   
            // if(boundary != '\n') {
            //     let pos = line.length - 1;
            //     while(pos > 0 && line[pos--] != '\n');
            //     line = line.substring(0, pos); // Bruce.Xin: remove boundary and prefix of boundary
            //     i = mhtml.indexOf('\n', i); // Bruce.Xin: skip to next line
            // }
            
            // Return the (decoded) line.
            if (encoding === 'quoted-printable') {
                console.log('line', line);
                let linestr = QuotedPrintable.decode(line);
                console.log('qp line', linestr);
                return linestr;
            }
            if (encoding === 'base64') {
                console.log('b64 line', line);
                return line.trim();
            }
            return line;
        }

         // Returns the next line from the index.
         function getLine1(encoding, boundary='\n') {
            assert(i >= 0, `Invalid string index {${i}}, may be data corruption; Line ${l}`);
            const j = i;

            // Wait until a newline character is encountered or when we exceed the str length.
            // while (mhtml[i] !== '\n' && assert(i++ < mhtml.length - 1, 'Unexpected EOF'));
            // i++; l++;
            // let line = mhtml.substring(j, i);  

            i = mhtml.indexOf(boundary, i);
            assert(i >= 0, `Invalid string index {${i}} result when found boundary, may be data corruption; Line ${l}`);
            let line = mhtml.substring(j, i);   
            l += line.split('\n').length;     
            i += boundary.length;   
            if(boundary != '\n') {
                let pos = line.length - 1;
                while(pos > 0 && line[pos--] != '\n');
                line = line.substring(0, pos); // Bruce.Xin: remove boundary and prefix of boundary
                i = mhtml.indexOf('\n', i); // Bruce.Xin: skip to next line
            }
            
            // Return the (decoded) line.
            if (encoding === 'quoted-printable') {
                console.log('line', line);
                let linestr = QuotedPrintable.decode(line);
                console.log('qp line', linestr);
                return linestr;
            }
            if (encoding === 'base64') {
                console.log('b64 line', line, line.split('\n').length);
                let trims = line.split('\n').map((data) => {return data.trim();}).join('');
                console.log('b64 trims data', trims);
                return trims;
                // return line.trim();
            }
            return line;
        }

        // Splits headers from the first instance of ':'.
        function splitHeaders(line, obj) {
            const m = line.indexOf(':');
            if (m > -1) {
                key = line.substring(0, m).trim();
                obj[key] = line.substring(m + 1, line.length).trim();
            } else {
                assert(typeof key !== 'undefined', `Missing MHTML headers; Line ${l}`);
                obj[key] += line.trim();
            }
        }

        while (state != MHTML_FSM.MHTML_END) {
            switch(state) {
                // Fetch document headers including the boundary to use.
                case MHTML_FSM.MHTML_HEADERS: {
                    next = getLine();
                    // Use a new line or null character to determine when we should
                    // stop processing headers.
                    if (next != 0 && next != '\n') {
                        splitHeaders(next, headers);
                    } else {
                        assert(typeof headers['Content-Type'] !== 'undefined', `Missing document content type; Line ${l}`);
                        const matches = headers['Content-Type'].match(/boundary=(.*)/m);

                        // Ensure the extracted boundary exists.
                        assert(matches != null, `Missing boundary from document headers; Line ${l}`);
                        boundary = matches[1].replace(/\"/g,'');

                        trim();
                        next = getLine();

                        // Expect the next boundary to appear.
                        assert(next.includes(boundary), `Expected boundary; Line ${l}`);
                        content = { };
                        state = MHTML_FSM.MTHML_CONTENT;
                    }
                    break;
                }

                // Parse and store content headers.
                case MHTML_FSM.MTHML_CONTENT: {
                    next = getLine();

                    // Use a new line or null character to determine when we should
                    // stop processing headers.
                    if (next != 0 && next != '\n') {
                        splitHeaders(next, content);
                    } else {
                        encoding = content['Content-Transfer-Encoding'];
                        type     = content['Content-Type'];
                        id       = content['Content-ID'];
                        location = content['Content-Location'];

                        console.log('content ', content);

                        // Assume the first boundary to be the document.
                        if (typeof index === 'undefined') {
                            index = location;
                            assert(typeof index !== 'undefined' && type === "text/html", `Index not found; Line ${l}`);
                        }

                        // Ensure the extracted information exists.
                        assert(typeof id !== 'undefined' || typeof location !== 'undefined',
                            `ID or location header not provided;  Line ${l}`);
                        assert(typeof encoding !== 'undefined', `Content-Transfer-Encoding not provided;  Line ${l}`);
                        assert(typeof type     !== 'undefined', `Content-Type not provided; Line ${l}`);

                        asset = {
                            encoding : encoding,
                            type : type,
                            data : '',
                            id : id,
                            location: location
                        };

                        // Keep track of frames by ID.
                        if (typeof id !== 'undefined') {
                            frames[id] = asset;
                        }

                        // Keep track of resources by location.
                        if (typeof location !== 'undefined' && typeof media[location] === 'undefined') {
                            media[location] = asset;
                        }

                        trim();
                        content = { };
                        state = MHTML_FSM.MHTML_DATA;
                    }
                    break;
                }

                // Map data to content.
                // case MHTML_FSM.MHTML_DATA: {
                //     next = getLine(encoding, boundary);
                //     // assert.data = next;

                //     // Build the decoded string.
                //     while (!next.includes(boundary)) {
                //         asset.data += next;
                //         next = getLine(encoding);
                //     }

                //     try {
                //         // Decode unicode.
                //         asset.data = decodeURIComponent(escape(asset.data));
                //     } catch (e) { e; }

                //     // Ignore assets if 'htmlOnly' is set.
                //     if (htmlOnly === true && typeof index !== 'undefined') {
                //         return parseDOM(asset.data);
                //     }

                //     // console.log(`total ${mhtml.length} i ${i} boundary ${boundary}`);


                //     // if(i < mhtml.length - 1) {
                //     //     if(mhtml[i] != '\n' ) {
                //     //         getLine(); // Bruce.Xin: boundary is always single line, and getLine with boundary doesn't reach end of line, so skip to line end.
                //     //     } else {
                //     //         trim();
                //     //     }
                //     // }
                    
                //     console.log(`total ${mhtml.length} i ${i} boundary ${boundary}`);

                //     // Set the finishing state if there are no more characters.
                //     state = (i >= mhtml.length - 1 ? MHTML_FSM.MHTML_END : MHTML_FSM.MTHML_CONTENT);
                //     break;
                // }
                case MHTML_FSM.MHTML_DATA: {
                    next = getLine1(encoding, boundary);
                    asset.data += next;

                    // Build the decoded string.
                    // while (!next.includes(boundary)) {
                    //     asset.data += next;
                    //     next = getLine(encoding);
                    // }

                    // try {
                    //     // Decode unicode.
                    //     asset.data = decodeURIComponent(escape(asset.data));
                    // } catch (e) { console.error(e); }

                    // Ignore assets if 'htmlOnly' is set.
                    if (htmlOnly === true && typeof index !== 'undefined') {
                        return parseDOM(asset.data);
                    }

                    // console.log(`total ${mhtml.length} i ${i} boundary ${boundary}`);


                    if(i < mhtml.length - 1) {
                        if(mhtml[i] != '\n' ) {
                            getLine(); // Bruce.Xin: boundary is always single line, and getLine with boundary doesn't reach end of line, so skip to line end.
                        } else {
                            trim();
                        }
                    }
                    
                    console.log(`total ${mhtml.length} i ${i} boundary ${boundary} data ${asset.data.length} index ${index}`);

                    // Set the finishing state if there are no more characters.
                    state = (i >= mhtml.length - 1 ? MHTML_FSM.MHTML_END : MHTML_FSM.MTHML_CONTENT);
                    break;
                }
            }
        }

        for(let key in media) {
            console.log('media ', key, media[key].type);
            // let data = media[key].data;
            // media[key].data = decodeURIComponent(escape(data));
        }

        // for(let key in frames) {
        //     console.log('frames ', key, frames[key]);
        //     let data = frames[key].data;
        //     frames[key].data = decodeURIComponent(escape(data));
        // }

        return {
            frames: frames,
            media: media,
            index: index
        };
    },

    /**
     * Convert
     *
     * Description: Accepts an mhtml string or parsed object and returns the converted html.
     * @param {mhtml} // The mhtml string or object.
     * @param {options.convertIframes} // Whether or not to include iframes in the converted response (defaults to false).
     * @param {options.parseDOM} // The callback to parse an HTML string.
     * @returns an html document element.
     */
    convert: (mhtml, { convertIframes = false, parseDOM = defaultDOMParser } = {}) => {
        let index, media, frames;  // Record-keeping.
        let style, base, img;      // DOM objects.
        let href, src;             // References.

        if (typeof mhtml === "string") {
            mhtml = mhtml2html.parse(mhtml);
        } else {
            assert(typeof mhtml === "object", 'Expected argument of type string or object');
        }

        frames = mhtml.frames;
        media  = mhtml.media;
        index  = mhtml.index;

        assert(typeof frames === "object", 'MHTML error: invalid frames');
        assert(typeof media  === "object", 'MHTML error: invalid media' );
        assert(typeof index  === "string", 'MHTML error: invalid index' );
        assert(media[index] && media[index].type === "text/html", 'MHTML error: invalid index');

        const dom = parseDOM(media[index].data);
        const documentElem = dom.window.document;
        const nodes = [ documentElem ];

        // Merge resources into the document.
        while (nodes.length) {
            const childNode = nodes.shift();

            // Resolve each node.
            childNode.childNodes.forEach(function(child) {
                if (child.getAttribute) {
                    href = child.getAttribute('href');
                    src  = child.getAttribute('src');
                }
                if (child.removeAttribute) {
                    child.removeAttribute('integrity');
                }
                switch(child.tagName) {
                    case 'HEAD':
                        // Link targets should be directed to the outer frame.
                        base = documentElem.createElement("base");
                        base.setAttribute("target", "_parent");
                        child.insertBefore(base, child.firstChild);
                        break;

                    case 'LINK':
                        // console.log('LINK', child, child['rel']);
                        // if (child['rel'] === 'dns-prefetch') {
                        //     return;
                        // } else 
                        if (typeof media[href] !== 'undefined' && media[href].type === 'text/css') {
                            // Embed the css into the document.
                            style = documentElem.createElement('style');
                            style.type = 'text/css';
                            if(child.media !== undefined) {
                                style.media = child.media;
                                console.log('apple child media to style ', style.media);
                            }
                            media[href].data = replaceReferences(media, href, media[href].data);
                            style.appendChild(documentElem.createTextNode(media[href].data));
                            childNode.replaceChild(style, child);
                        }
                        break;

                    case 'STYLE':
                        style = documentElem.createElement('style');
                        style.type = 'text/css';
                        style.appendChild(documentElem.createTextNode(replaceReferences(media, index, child.innerHTML)));
                        childNode.replaceChild(style, child);
                        break;

                    case 'IMG':
                        img = null;
                        if (typeof media[src] !== 'undefined' && media[src].type.includes('image')) {
                            console.log(`media location ${src} ${media[src].data}`);
                            // Embed the image into the document.
                            try {
                                img = convertAssetToDataURI(media[src]);
                            } catch(e) {
                                console.warn(e);
                            }
                            if (img !== null) {
                                child.setAttribute('src', img);
                            }
                        }
                        child.style.cssText = replaceReferences(media, index, child.style.cssText);
                        break;

                    case 'IFRAME':
                        if (convertIframes === true && src) {
                            const id = `<${src.split('cid:')[1]}>`;
                            const frame = frames[id];

                            if (frame && frame.type === 'text/html') {
                                const iframe = mhtml2html.convert({
                                    media: Object.assign({}, media, { [id] : frame }),
                                    frames: frames,
                                    index: id,
                                }, { convertIframes, parseDOM });
                                child.src = `data:text/html;charset=utf-8,${encodeURIComponent(
                                    iframe.window.document.documentElement.outerHTML
                                )}`;
                            }
                        }
                        break;

                    default:
                        if (child.style) {
                            let new_css = replaceReferences(media, index, child.style.cssText);
                            // HACK mikhailp: replace CSS only if it changed - prevent losing
                            // inline styles because of JSDOM bugs with parsing CSS
                            if (new_css && new_css!=child.style.cssText)
                                child.style.cssText = new_css;
                        }
                        break;
                }
                nodes.push(child);
            });
        }
        return dom;
    }
};

export default mhtml2html;