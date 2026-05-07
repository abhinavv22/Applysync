document.addEventListener('DOMContentLoaded', () => {
    
    // --- 1. Tooltip Parallax Animation ---
    const visualContainer = document.querySelector('.visual-container');
    const tooltips = document.querySelectorAll('.tooltip');
    
    if (visualContainer && tooltips.length > 0) {
        let rect = visualContainer.getBoundingClientRect();
        let centerX = rect.left + rect.width / 2;
        let centerY = rect.top + rect.height / 2;

        window.addEventListener('resize', () => {
            rect = visualContainer.getBoundingClientRect();
            centerX = rect.left + rect.width / 2;
            centerY = rect.top + rect.height / 2;
        });

        window.addEventListener('mousemove', (e) => {
            const mouseX = e.clientX;
            const mouseY = e.clientY;
            
            const diffX = (mouseX - centerX) / (window.innerWidth / 2);
            const diffY = (mouseY - centerY) / (window.innerHeight / 2);

            tooltips.forEach(tooltip => {
                const speed = parseFloat(tooltip.getAttribute('data-speed') || '1');
                tooltip.style.marginLeft = `${diffX * 10 * speed}px`;
                tooltip.style.marginTop = `${diffY * 10 * speed}px`;
            });
        });
    }

    // --- 2. Live Counter Animation ---
    const counters = document.querySelectorAll('.counter');
    let hasAnimated = false;

    // Format number with commas
    const formatNumber = (num) => {
        return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    };

    const animateCounters = () => {
        counters.forEach(counter => {
            const target = +counter.getAttribute('data-target');
            const duration = 2000; // ms
            const increment = target / (duration / 16); // 60fps = 16ms per frame
            
            let current = 0;
            const updateCounter = () => {
                current += increment;
                if (current < target) {
                    counter.innerText = formatNumber(Math.ceil(current));
                    requestAnimationFrame(updateCounter);
                } else {
                    counter.innerText = formatNumber(target);
                }
            };
            updateCounter();
        });
    };

    // Use Intersection Observer to trigger counter animation when in view
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting && !hasAnimated) {
                animateCounters();
                hasAnimated = true;
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.5 });
    
    const statsSection = document.querySelector('.hero-stats');
    if (statsSection) {
        observer.observe(statsSection);
    }

    // --- 3. FAQ Accordion Logic ---
    const faqItems = document.querySelectorAll('.faq-item');
    
    faqItems.forEach(item => {
        const question = item.querySelector('.faq-question');
        question.addEventListener('click', () => {
            faqItems.forEach(faq => {
                if (faq !== item) {
                    faq.classList.remove('active');
                }
            });
            item.classList.toggle('active');
        });
    });

    // --- 4. Interactive How It Works Stepper ---
    const stepItems = document.querySelectorAll('.step-item');
    const stepPanels = document.querySelectorAll('.step-visual-panel');
    let currentStep = 0;
    let stepTimer = null;
    const STEP_DURATION = 5000; // 5 seconds per step

    function setActiveStep(index) {
        // Remove active from all
        stepItems.forEach(item => {
            item.classList.remove('active');
            // Reset progress animation
            const fill = item.querySelector('.step-progress-fill');
            if (fill) {
                fill.style.animation = 'none';
                fill.offsetHeight; // Force reflow
                fill.style.animation = '';
            }
        });
        stepPanels.forEach(panel => panel.classList.remove('active'));

        // Set new active
        currentStep = index;
        stepItems[currentStep].classList.add('active');
        stepPanels[currentStep].classList.add('active');
    }

    function nextStep() {
        setActiveStep((currentStep + 1) % stepItems.length);
    }

    function startAutoPlay() {
        stopAutoPlay();
        stepTimer = setInterval(nextStep, STEP_DURATION);
    }

    function stopAutoPlay() {
        if (stepTimer) {
            clearInterval(stepTimer);
            stepTimer = null;
        }
    }

    // Click handler
    stepItems.forEach((item, i) => {
        item.addEventListener('click', () => {
            setActiveStep(i);
            startAutoPlay(); // Reset timer on click
        });
    });

    // Pause on hover
    const stepperLayout = document.querySelector('.stepper-layout');
    if (stepperLayout) {
        stepperLayout.addEventListener('mouseenter', stopAutoPlay);
        stepperLayout.addEventListener('mouseleave', startAutoPlay);
    }

    // Start auto-cycling
    if (stepItems.length > 0) {
        setActiveStep(0);
        startAutoPlay();
    }

    // --- Waitlist Email Capture ---
    const waitlistForms = document.querySelectorAll('.waitlist-form-el');
    waitlistForms.forEach(form => {
        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const emailInput = form.querySelector('.waitlist-email');
            const successMsg = form.parentElement.querySelector('.waitlist-success');
            const email = emailInput.value.trim();
            
            if (email) {
                // Store locally (future: send to Supabase waitlist table)
                const waitlist = JSON.parse(localStorage.getItem('applysync_waitlist') || '[]');
                waitlist.push({ email, timestamp: new Date().toISOString() });
                localStorage.setItem('applysync_waitlist', JSON.stringify(waitlist));

                // Show success
                form.style.display = 'none';
                if (successMsg) {
                    successMsg.style.display = 'flex';
                }
            }
        });
    });

    // --- Security Stepper Logic ---
    const secStepItems = document.querySelectorAll('.sec-step-item');
    const secPanels = document.querySelectorAll('.sec-visual-panel');
    let currentSecStep = 0;
    let secTimer = null;
    const SEC_STEP_DURATION = 5000;

    function setActiveSecStep(index) {
        secStepItems.forEach(item => {
            item.classList.remove('active');
            const fill = item.querySelector('.step-progress-fill');
            if (fill) { fill.style.animation = 'none'; fill.offsetHeight; fill.style.animation = ''; }
        });
        secPanels.forEach(panel => panel.classList.remove('active'));

        currentSecStep = index;
        secStepItems[currentSecStep].classList.add('active');
        secPanels[currentSecStep].classList.add('active');
    }

    function nextSecStep() {
        setActiveSecStep((currentSecStep + 1) % secStepItems.length);
    }

    function startSecAutoPlay() {
        stopSecAutoPlay();
        secTimer = setInterval(nextSecStep, SEC_STEP_DURATION);
    }

    function stopSecAutoPlay() {
        if (secTimer) { clearInterval(secTimer); secTimer = null; }
    }

    secStepItems.forEach((item, i) => {
        item.addEventListener('click', () => {
            setActiveSecStep(i);
            startSecAutoPlay();
        });
    });

    const secStepperLayout = document.getElementById('security-stepper');
    if (secStepperLayout) {
        secStepperLayout.addEventListener('mouseenter', stopSecAutoPlay);
        secStepperLayout.addEventListener('mouseleave', startSecAutoPlay);
    }

    if (secStepItems.length > 0) {
        setActiveSecStep(0);
        startSecAutoPlay();
    }

});
