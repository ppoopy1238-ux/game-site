/**
 * Standalone Sublevel proxy bridge test.
 * Add this file as Proxy.gs in a SEPARATE Google Apps Script project.
 * It does not modify or replace Code.gs.
 *
 * The browser calls these functions with google.script.run. Apps Script then
 * calls Cloudflare server-to-server, so the iframe itself is populated with
 * returned HTML (srcdoc), not a Cloudflare URL.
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
  var target;

  try {
    target = new URL(String(destination || '').trim());
  } catch (e) {
    throw new Error('Enter a complete website address beginning with https:// or http://.');
  }

  if (!/^https?:$/.test(target.protocol) || target.username || target.password) {
    throw new Error('Only public HTTP and HTTPS website addresses are supported.');
  }

  var authToken = String(token || '').trim();
  if (!authToken) {
    throw new Error('Enter a current Sublevel sign-in token. The Worker browse route requires authentication.');
  }

  var endpoint = base + '/browse?url=' + encodeURIComponent(target.href) +
    '&token=' + encodeURIComponent(authToken);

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
  var parsed;

  try {
    parsed = new URL(raw);
  } catch (e) {
    throw new Error('Enter a valid Cloudflare Worker URL.');
  }

  if (parsed.protocol !== 'https:' || parsed.username || parsed.password ||
      parsed.search || parsed.hash || parsed.pathname !== '/') {
    throw new Error('The Worker address must be an HTTPS origin without a path, query, or credentials.');
  }

  // This test bridge is intentionally restricted to Cloudflare Workers domains.
  if (!/\.workers\.dev$/i.test(parsed.hostname)) {
    throw new Error('For this test, the Worker host must end in .workers.dev.');
  }

  return parsed.origin;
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
