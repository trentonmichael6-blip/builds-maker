// If Bungie.net sends someone back to any page other than return.html (because the
// app registration's redirect URL is the site address), finish the sign-in there
// instead of silently showing the login page again.
{
  const params = new URLSearchParams(window.location.search);
  if (
    params.has('code') &&
    params.has('state') &&
    !window.location.pathname.endsWith('/return.html')
  ) {
    window.location.replace(`${$PUBLIC_PATH}return.html${window.location.search}`);
  }
}

window.onerror = (message, source, line, col, error) => {
  const params = { message, source, line, col };
  // eslint-disable-next-line no-console
  console.log(params, error);
  const errorBox = document.querySelector('#errorreport');
  if (errorBox) {
    errorBox.textContent = Object.entries(params)
      // eslint-disable-next-line @typescript-eslint/restrict-template-expressions, @typescript-eslint/no-base-to-string
      .map(([k, v]) => `${k}:\n  ${v}`)
      .join('\n');
  }
};

// The lettering loads without holding up the page, then switches on
{
  const lettering = document.querySelector('#lettering');
  const show = () => {
    if (lettering) {
      lettering.media = 'all';
    }
  };
  if (lettering?.sheet) {
    show();
  } else {
    lettering?.addEventListener('load', show);
  }
}
