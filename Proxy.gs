/**
 * Standalone Sublevel proxy bridge test.
 * Add this file as Proxy.gs in a SEPARATE Google Apps Script project.
 * It does not modify or replace Code.gs.
 *
 * The browser calls these functions with google.script.run. Apps Script then
 * calls Cloudflare server-to-server, so the iframe itself is populated with
 * returned HTML (srcdoc), not a Cloudflare URL.
 */

// Fallback icon helper for launcher Code.gs files that call withIcon_().
function withIcon_(output) {
  try {
    output.setFaviconUrl('https://ssl.gstatic.com/docs/doclist/images/drive_2022q3_32dp.png');
  } catch (e) {}
  return output;
}

/**
 * Web-app entry point for the standalone proxy test.
 * In the Apps Script project, add the repository's proxy.html as an HTML
 * file named "proxy" (without the .html extension).
 *
 * IMPORTANT: This project must have only one doGet(e) function. If you also
 * copy the main Sublevel Code.gs, keep its launcher doGet instead and remove
 * this one; the proxyTestHealth/proxyTestBrowse functions can stay here.
 */
function doGet(e) {
  return HtmlService.createHtmlOutputFromFile('proxy')
    .setTitle('Sublevel Proxy Bridge Test')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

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

  var authToken = String(token || '').trim();
  if (!authToken) {
    throw new Error('Enter a current Sublevel sign-in token. The Worker browse route requires authentication.');
  }

  var endpoint = base + '/browse?url=' + encodeURIComponent(target) +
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
