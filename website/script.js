document.addEventListener('DOMContentLoaded', () => {
    
    // --- 0. Mobile Menu Toggle ---
    const menuToggle = document.querySelector('.menu-toggle');
    const navLinks = document.querySelector('.nav-links');
    
    if (menuToggle && navLinks) {
        menuToggle.addEventListener('click', () => {
            navLinks.classList.toggle('show');
            // Toggle hamburger icon to X or similar (optional, but good for UX)
            const icon = menuToggle.querySelector('svg');
            if (navLinks.classList.contains('show')) {
                icon.innerHTML = '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>';
            } else {
                icon.innerHTML = '<line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line>';
            }
        });

        // Close menu when clicking a link
        navLinks.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                navLinks.classList.remove('show');
                const icon = menuToggle.querySelector('svg');
                icon.innerHTML = '<line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line>';
            });
        });
    }
    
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

    // --- 5. Waitlist Logic & Add to Chrome Hook ---

    // Hook the Add to Chrome Button
    const btnChrome = document.getElementById('cta-chrome');
    if (btnChrome) {
        btnChrome.addEventListener('click', (e) => {
            e.preventDefault();
            alert("We will launch shortly!");
        });
    }

    // Setup Supabase Waitlist Submission
    if (typeof supabase !== 'undefined') {
        const SUPABASE_URL = "https://qhscorqjqfxjnevzqlut.supabase.co";
        const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFoc2NvcnFqcWZ4am5ldnpxbHV0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzM3NzI0ODgsImV4cCI6MjA4OTM0ODQ4OH0.ULkiZSUXJHrG3PrYTJ01C8e8S7cB2r3Jx1e9gVn48Mk";
        const sbClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

        const waitlistForms = document.querySelectorAll('.waitlist-form-el');

        if (waitlistForms.length > 0 && sbClient) {
            waitlistForms.forEach(form => {
                const waitlistEmailInput = form.querySelector('.waitlist-email');
                const waitlistConsent = form.querySelector('.waitlist-consent');
                const submitBtn = form.querySelector('.waitlist-submit') || form.querySelector('button[type="submit"]');
                const formWrapper = form.parentElement;
                const successMsg = formWrapper.querySelector('.waitlist-success');
                const errorMsg = formWrapper.querySelector('.waitlist-error');

                form.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    
                    if (waitlistConsent && !waitlistConsent.checked) {
                        if(errorMsg) {
                            errorMsg.textContent = "You must agree to the Privacy Policy and Terms of Service.";
                            errorMsg.style.display = 'block';
                        }
                        return;
                    }

                    const emailValue = waitlistEmailInput.value.trim();
                    if (!emailValue || !emailValue.includes('@')) {
                        if(errorMsg) {
                            errorMsg.textContent = "Please enter a valid email address.";
                            errorMsg.style.display = 'block';
                        }
                        return;
                    }

                    // Hide error, disable button
                    if(errorMsg) errorMsg.style.display = 'none';
                    if(submitBtn) {
                        submitBtn.textContent = 'Joining...';
                        submitBtn.disabled = true;
                    }

                    try {
                        const { error } = await sbClient
                            .from('waitlist')
                            .insert([{ 
                                email: emailValue,
                                source: document.referrer || 'direct'
                            }]);

                        if (error) {
                            if (error.code === '23505') { // Postgres Unique Violation
                                throw new Error("This email is already on the waitlist!");
                            }
                            throw error;
                        }

                        // Success state
                        form.style.display = 'none';
                        if(successMsg) successMsg.style.display = 'block';
                        
                    } catch (err) {
                        if(errorMsg) {
                            errorMsg.textContent = err.message || "Failed to join waitlist. Try again later.";
                            errorMsg.style.display = 'block';
                        }
                        if(submitBtn) {
                            submitBtn.textContent = 'Join Waitlist';
                            submitBtn.disabled = false;
                        }
                    }
                });
            });
        }
    } else {
        console.warn("Supabase library not loaded. Waitlist feature will not work.");
    }
});

// --- Pricing Toggle Logic ---
let isYearly = false;
window.togglePricing = function() {
    isYearly = !isYearly;
    const btn = document.getElementById('pricing-toggle-btn');
    const lblMonthly = document.getElementById('label-monthly');
    const lblYearly = document.getElementById('label-yearly');
    
    const amount = document.getElementById('price-amount');
    const period = document.getElementById('price-period');
    const inr = document.getElementById('price-inr');
    
    if (isYearly) {
        btn.classList.add('yearly');
        lblYearly.classList.add('active');
        lblMonthly.classList.remove('active');
        
        // Annual Pricing ($69 / INR 5,699)
        amount.innerText = '69';
        period.innerText = '/year';
        inr.innerText = '₹5,699/year';
    } else {
        btn.classList.remove('yearly');
        lblMonthly.classList.add('active');
        lblYearly.classList.remove('active');
        
        // Monthly Pricing ($9 / INR 749)
        amount.innerText = '9';
        period.innerText = '/mo';
        inr.innerText = '₹749/mo';
    }
}

// --- Scroll Slider Logic ---
document.addEventListener('DOMContentLoaded', () => {
    const textSlides = document.querySelectorAll('.text-slide');
    const visuals = document.querySelectorAll('.slider-visual');

    if (textSlides.length > 0) {
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    // Activate text slide
                    textSlides.forEach(s => s.classList.remove('active'));
                    entry.target.classList.add('active');

                    // Activate corresponding visual
                    const targetId = entry.target.getAttribute('data-target');
                    visuals.forEach(v => {
                        if (v.id === targetId) {
                            v.classList.add('active');
                        } else {
                            v.classList.remove('active');
                        }
                    });
                }
            });
        }, {
            root: null,
            rootMargin: '-40% 0px -40% 0px', // Triggers when slide is roughly in middle 20% of screen
            threshold: 0
        });

        textSlides.forEach(slide => observer.observe(slide));
    }
});
