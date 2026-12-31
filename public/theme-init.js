(function () {
  try {
    var dark = localStorage.getItem('aegis-academy.theme') !== 'light'
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  } catch (e) {}
})()
