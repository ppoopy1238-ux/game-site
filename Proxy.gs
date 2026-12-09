/**
 * Sublevel Apps Script ↔ Cloudflare proxy bridge.
 * Add this as Proxy.gs alongside the existing main Code.gs.
 * Code.gs remains the only file that defines doGet(e).
 *
 * The browser calls these functions with google.script.run. Apps Script
 * fetches authenticated HTML from the Cloudflare Worker and returns it for
 * the main site's iframe srcdoc. Rewritten page assets/links continue through
 * the authenticated Cloudflare /browse and /search routes.
 */

var PROXY_TEST_DEFAULT_WORKER = 'https://sublevel-proxy.ppoopy1238.workers.dev';
var PROXY_TEST_MAX_BYTES = 2800000;

function proxyTestHealth(workerBase) {
  var base = proxyTestValidateWorker_(workerBase);
  var response = UrlFetchApp.fetch(base + '/health', {
    method: 'get',
    muteHttpExceptions: true,
    followRedirects: false
  });
  return proxyTestResult_(response);
}

function proxyTestBrowse(workerBase, destination, token) {
  var base = proxyTestValidateWorker_(workerBase);
  var target = String(destination || '').trim();

  if (!/^https?:\/\/[^\s]+$/i.test(target) || /[\r\n]/.test(target)) {
    throw new Error('Enter a complete website address beginning with https:// or http://.');
  }

  var authority = target.match(/^https?:\/\/([^/?#]+)/i);
  if (!authority || authority[1].indexOf('@') !== -1) {
    throw new Error('Website addresses containing usernames or passwords are not supported.');
  }

  var host = authority[1].replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host === 'localhost' || /(^|\.)(localhost|local|internal)$/.test(host) ||
      /^(127\.|10\.|192\.168\.|169\.254\.)/.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)) {
    throw new Error('Private and local network addresses are not supported.');
  }

  var endpoint = base + '/test-browse?url=' + encodeURIComponent(target);

  var response = UrlFetchApp.fetch(endpoint, {
    method: 'get',
    muteHttpExceptions: true,
    followRedirects: false,
    headers: {
      'Accept': 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8'
    }
  });

  return proxyTestResult_(response);
}

function proxyTestValidateWorker_(value) {
  var raw = String(value || PROXY_TEST_DEFAULT_WORKER).trim().replace(/\/+$/, '');
  var match = raw.match(/^https:\/\/([a-z0-9.-]+)$/i);

  if (!match || !/\.workers\.dev$/i.test(match[1])) {
    throw new Error('For this test, enter an HTTPS Cloudflare Worker address ending in .workers.dev, with no path or query string.');
  }

  return 'https://' + match[1].toLowerCase();
}

function proxyTestResult_(response) {
  var status = response.getResponseCode();
  var headers = response.getAllHeaders();
  var contentType = '';
  Object.keys(headers).some(function (key) {
    if (String(key).toLowerCase() === 'content-type') {
      contentType = String(headers[key]);
      return true;
    }
    return false;
  });

  var body = response.getContentText() || '';
  var bytes = Utilities.newBlob(body).getBytes().length;
  var truncated = bytes > PROXY_TEST_MAX_BYTES;

  if (truncated) {
    body = body.slice(0, PROXY_TEST_MAX_BYTES);
  }

  return {
    ok: status >= 200 && status < 300,
    status: status,
    contentType: contentType,
    body: body,
    truncated: truncated,
    bytes: bytes
  };
}


/**
 * Production bridge used by Index(Google).html.
 * kind: "browse" or "search"
 */
function sublevelProxyFetch(kind, workerBase, value, token, engine, searchType) {
  var base = sublevelProxyValidateWorker_(workerBase);
  var session = String(token || '').trim();
  if (!session || session.length > 4096) {
    throw new Error('Your Sublevel session is missing. Please sign in again.');
  }

  var endpoint;
  if (kind === 'search') {
    var query = String(value || '').trim();
    if (!query) throw new Error('Enter a search term.');
    if (query.length > 300) throw new Error('Search query is too long.');
    var allowedTypes = ['web', 'images', 'videos', 'news', 'maps'];
    var type = allowedTypes.indexOf(String(searchType || 'web')) >= 0
      ? String(searchType || 'web') : 'web';
    var allowedEngines = ['ddg', 'google', 'bing', 'wiki'];
    var selectedEngine = allowedEngines.indexOf(String(engine || 'ddg')) >= 0
      ? String(engine || 'ddg') : 'ddg';
    endpoint = base + '/search?q=' + encodeURIComponent(query) +
      '&engine=' + encodeURIComponent(selectedEngine) +
      '&type=' + encodeURIComponent(type) +
      '&token=' + encodeURIComponent(session);
  } else if (kind === 'browse') {
    var destination = String(value || '').trim();
    if (!/^https?:\\/\\/[^\\s]+$/i.test(destination) || /[\\r\\n]/.test(destination)) {
      throw new Error('Enter a complete website address.');
    }
    var authority = destination.match(/^https?:\\/\\/([^/?#]+)/i);
    if (!authority || authority[1].indexOf('@') !== -1) {
      throw new Error('Website addresses containing usernames or passwords are not supported.');
    }
    endpoint = base + '/browse?url=' + encodeURIComponent(destination) +
      '&token=' + encodeURIComponent(session);
  } else {
    throw new Error('Unknown Sublevel proxy request.');
  }

  var response = UrlFetchApp.fetch(endpoint, {
    method: 'get',
    muteHttpExceptions: true,
    followRedirects: false,
    headers: {
      'Accept': 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
      'Cache-Control': 'no-cache'
    }
  });

  var status = response.getResponseCode();
  var headers = response.getAllHeaders();
  var contentType = '';
  Object.keys(headers).some(function(key) {
    if (String(key).toLowerCase() === 'content-type') {
      contentType = String(headers[key]);
      return true;
    }
    return false;
  });

  var body = response.getContentText() || '';
  var bytes = Utilities.newBlob(body).getBytes().length;
  var maxBytes = 2800000;
  if (bytes > maxBytes) {
    return {
      ok: false,
      status: 413,
      contentType: contentType,
      body: '',
      error: 'This page is too large for the Apps Script bridge. Try a lighter page.',
      bytes: bytes
    };
  }

  return {
    ok: status >= 200 && status < 300,
    status: status,
    contentType: contentType,
    body: body,
    bytes: bytes,
    error: status >= 200 && status < 300 ? '' :
      (status === 401 ? 'Your session expired. Please sign in again.' :
       'Cloudflare proxy returned HTTP ' + status + '.')
  };
}

function sublevelProxyValidateWorker_(value) {
  var raw = String(value || PROXY_TEST_DEFAULT_WORKER).trim().replace(/\\/+$/, '');
  var match = raw.match(/^https:\\/\\/([a-z0-9.-]+)$/i);
  if (!match || !/\\.workers\\.dev$/i.test(match[1])) {
    throw new Error('Enter the HTTPS Cloudflare Worker URL ending in .workers.dev.');
  }
  return 'https://' + match[1].toLowerCase();
}
