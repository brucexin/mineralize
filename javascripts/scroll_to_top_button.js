'use strict'

document.addEventListener('DOMContentLoaded', function() {
    // console.log('DOMContentLoaded ', window.location.pathname);
    // console.log('DOMContentLoaded ');
    createScrollToTopButton();
});

// ======================================================================== //
// Scroll to top button  //
function createScrollToTopButton() {
  const scrollToTopButton = document.createElement('button');
  scrollToTopButton.innerText = '';
  scrollToTopButton.className = 'scroll-to-top';
  document.body.appendChild(scrollToTopButton);

  function scrollToTop() {
    // window.scrollTo({ top: 0, behavior: 'smooth' });
    window.scrollTo({ top: 0});
}

  scrollToTopButton.addEventListener('click', scrollToTop);

  function checkScrollPosition() {
    const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
    const footer = document.getElementById('footer');
    if (!footer) {
        return;
    }
    const footerRect = footer.getBoundingClientRect();
    const footerTop = footerRect.top + window.scrollY;

    if (scrollableHeight > 0 && window.scrollY > 0) {
        scrollToTopButton.style.display = 'block';
    } else {
        scrollToTopButton.style.display = 'none';
    }

    // Adjust button position to be above the footer
    if (window.scrollY + window.innerHeight > footerTop) {
        scrollToTopButton.style.bottom = `${window.scrollY + window.innerHeight - footerTop + 1}px`;
    } else {
        scrollToTopButton.style.bottom = '20px';
    }
    scrollToTopButton.style.right = '1px';
}

  // Check scroll position when the page is first loaded
  checkScrollPosition();

  // Show/hide the button based on scroll position
  window.addEventListener('scroll', function() {
      checkScrollPosition();
  });

  window.addEventListener('resize', function() {
    checkScrollPosition();
});


  window.addEventListener('beforeunload', () => {
      scrollToTopButton.removeEventListener('click', scrollToTop);
  });

  console.log('scrollToTopButton created', scrollToTopButton);
}