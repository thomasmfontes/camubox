import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './LockerPromoBanner.css';

export default function LockerPromoBanner({ onFilterEconomic, onResetFilter, isEconomicEnabled = true }) {
    const [currentSlide, setCurrentSlide] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    const [dragOffset, setDragOffset] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [trackOffset, setTrackOffset] = useState(-100); // Base: -100% (current is centered)
    
    // Drag & Animation Refs
    const startXRef = useRef(0);
    const startYRef = useRef(0);
    const currentXRef = useRef(0);
    const startTimeRef = useRef(0);
    const isHorizontalSwipeRef = useRef(null);
    const wasDraggedRef = useRef(false);
    const isAnimatingRef = useRef(false);
    const isDraggingRef = useRef(false);

    const scrollToLockers = useCallback(() => {
        const target = document.querySelector('.matrix-container') || document.querySelector('.locker-wall') || document.querySelector('.filter-bar-premium');
        if (target) {
            const topbarOffset = 85; // 70px fixed topbar + 15px pleasant breathing room
            const elementPosition = target.getBoundingClientRect().top;
            const offsetPosition = elementPosition + window.pageYOffset - topbarOffset;
            window.scrollTo({
                top: Math.max(0, offsetPosition),
                behavior: 'smooth'
            });
        }
    }, []);

    const slides = [
        ...(isEconomicEnabled ? [{
            id: 'linha-economica',
            imageDesktop: '/assets/banners/banner-economico-desktop.png',
            imageMobile: '/assets/banners/banner-economico-mobile.png',
            alt: 'Linha Econômica CAMUBOX - Economize no seu semestre na fileira inferior',
            action: () => {
                if (onFilterEconomic) onFilterEconomic();
                scrollToLockers();
            }
        }] : []),
        {
            id: 'ergonomia',
            imageDesktop: '/assets/banners/banner-ergonomia-desktop.png',
            imageMobile: '/assets/banners/banner-ergonomia-mobile.png',
            alt: 'Rotina Leve CAMUBOX - Seu semestre com mais conforto',
            action: () => {
                if (onResetFilter) onResetFilter();
                scrollToLockers();
            }
        },
        {
            id: 'jaleco',
            imageDesktop: '/assets/banners/banner-jaleco-desktop.png',
            imageMobile: '/assets/banners/banner-jaleco-mobile.png',
            alt: 'Esqueceu o Jaleco? - Guarde seu jaleco no campus com a CAMUBOX',
            action: () => {
                if (onResetFilter) onResetFilter();
                scrollToLockers();
            }
        }
    ];

    const safeCurrentSlide = currentSlide % slides.length;
    const prevIdx = (safeCurrentSlide - 1 + slides.length) % slides.length;
    const nextIdx = (safeCurrentSlide + 1) % slides.length;

    // Infinite 3-slot virtual model: [Prev, Current, Next]
    const visibleSlots = [
        { key: `prev-${prevIdx}`, slot: 'prev', slide: slides[prevIdx] },
        { key: `current-${safeCurrentSlide}`, slot: 'current', slide: slides[safeCurrentSlide] },
        { key: `next-${nextIdx}`, slot: 'next', slide: slides[nextIdx] }
    ];

    const nextSlide = useCallback(() => {
        if (isAnimatingRef.current) return;
        isAnimatingRef.current = true;
        setIsAnimating(true);
        setTrackOffset(-200); // Slide forward to Next slot

        setTimeout(() => {
            setCurrentSlide(prev => (prev + 1) % slides.length);
            setTrackOffset(-100);
            setIsAnimating(false);
            isAnimatingRef.current = false;
        }, 450);
    }, [slides.length]);

    const prevSlide = useCallback(() => {
        if (isAnimatingRef.current) return;
        isAnimatingRef.current = true;
        setIsAnimating(true);
        setTrackOffset(0); // Slide backward to Prev slot

        setTimeout(() => {
            setCurrentSlide(prev => (prev - 1 + slides.length) % slides.length);
            setTrackOffset(-100);
            setIsAnimating(false);
            isAnimatingRef.current = false;
        }, 450);
    }, [slides.length]);

    const goToSlide = useCallback((targetIdx) => {
        if (targetIdx === currentSlide || isAnimatingRef.current) return;
        isAnimatingRef.current = true;
        setIsAnimating(true);

        // Determine circular direction
        let forward = targetIdx > currentSlide;
        if (currentSlide === 0 && targetIdx === slides.length - 1) forward = false;
        if (currentSlide === slides.length - 1 && targetIdx === 0) forward = true;

        setTrackOffset(forward ? -200 : 0);

        setTimeout(() => {
            setCurrentSlide(targetIdx);
            setTrackOffset(-100);
            setIsAnimating(false);
            isAnimatingRef.current = false;
        }, 450);
    }, [currentSlide, slides.length]);

    // Auto-advance timer (6.5s) - paused on hover, drag, or active animation
    useEffect(() => {
        if (isPaused || isDragging || isAnimating) return;
        const interval = setInterval(nextSlide, 6500);
        return () => clearInterval(interval);
    }, [isPaused, isDragging, isAnimating, nextSlide]);

    // --- Interactive Drag & Touch Gestures ---
    const handleDragStart = (clientX, clientY) => {
        if (isAnimatingRef.current) return;
        startXRef.current = clientX;
        startYRef.current = clientY;
        currentXRef.current = clientX;
        startTimeRef.current = Date.now();
        isHorizontalSwipeRef.current = null;
        wasDraggedRef.current = false;
        isDraggingRef.current = true;
        setIsDragging(true);
        setDragOffset(0);
    };

    const handleDragMove = (clientX, clientY, e) => {
        if (!isDraggingRef.current || isAnimatingRef.current) return;
        currentXRef.current = clientX;
        const deltaX = clientX - startXRef.current;
        const deltaY = clientY - startYRef.current;

        // Determine intent (horizontal swipe vs vertical page scroll)
        if (isHorizontalSwipeRef.current === null) {
            if (Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6) {
                if (Math.abs(deltaX) >= Math.abs(deltaY)) {
                    isHorizontalSwipeRef.current = true;
                } else {
                    isHorizontalSwipeRef.current = false;
                    isDraggingRef.current = false;
                    setIsDragging(false);
                    return;
                }
            }
        }

        if (isHorizontalSwipeRef.current) {
            if (e && e.cancelable) {
                e.preventDefault();
            }
            if (Math.abs(deltaX) > 6) {
                wasDraggedRef.current = true;
            }
            setDragOffset(deltaX);
        }
    };

    const handleDragEnd = () => {
        if (!isDraggingRef.current) return;
        isDraggingRef.current = false;
        setIsDragging(false);

        if (isHorizontalSwipeRef.current && wasDraggedRef.current) {
            const deltaX = currentXRef.current - startXRef.current;
            const elapsed = Math.max(Date.now() - startTimeRef.current, 1);
            const velocity = Math.abs(deltaX) / elapsed;

            // Trigger slide on distance (> 40px) or quick flick (velocity > 0.25)
            if (deltaX < -40 || (deltaX < -15 && velocity > 0.25)) {
                // Dragged Left -> Advance to Next (slides in from right)
                isAnimatingRef.current = true;
                setIsAnimating(true);
                setTrackOffset(-200);
                setTimeout(() => {
                    setCurrentSlide(prev => (prev + 1) % slides.length);
                    setTrackOffset(-100);
                    setDragOffset(0);
                    setIsAnimating(false);
                    isAnimatingRef.current = false;
                }, 450);
                return;
            } else if (deltaX > 40 || (deltaX > 15 && velocity > 0.25)) {
                // Dragged Right -> Return to Prev (slides in from left)
                isAnimatingRef.current = true;
                setIsAnimating(true);
                setTrackOffset(0);
                setTimeout(() => {
                    setCurrentSlide(prev => (prev - 1 + slides.length) % slides.length);
                    setTrackOffset(-100);
                    setDragOffset(0);
                    setIsAnimating(false);
                    isAnimatingRef.current = false;
                }, 450);
                return;
            }
        }

        // Cancelled / insufficient drag: snap back to current
        isAnimatingRef.current = true;
        setIsAnimating(true);
        setTrackOffset(-100);
        setTimeout(() => {
            setDragOffset(0);
            setIsAnimating(false);
            isAnimatingRef.current = false;
        }, 300);
        isHorizontalSwipeRef.current = null;
    };

    const handleSlideClick = (slideAction) => {
        if (wasDraggedRef.current) return;
        slideAction();
    };

    // Calculate current transform string
    let transformStyle;
    if (isDragging && dragOffset !== 0) {
        transformStyle = `translateX(calc(-100% + ${dragOffset}px))`;
    } else {
        transformStyle = `translateX(${trackOffset}%)`;
    }

    return (
        <section 
            className="camubox-commercial-banner"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => {
                if (isDraggingRef.current) handleDragEnd();
                setIsPaused(false);
            }}
            onTouchStart={(e) => handleDragStart(e.touches[0].clientX, e.touches[0].clientY)}
            onTouchMove={(e) => handleDragMove(e.touches[0].clientX, e.touches[0].clientY, e)}
            onTouchEnd={handleDragEnd}
            onMouseDown={(e) => {
                if (e.button !== 0) return;
                // Ignore drag if clicking directly on a button or indicator
                if (e.target.closest('button')) return;
                handleDragStart(e.clientX, e.clientY);
            }}
            onMouseMove={(e) => handleDragMove(e.clientX, e.clientY, e)}
            onMouseUp={handleDragEnd}
            aria-label="Campanhas Promocionais CAMUBOX"
        >
            <div 
                className={`commercial-banner-track ${isAnimating ? 'is-animating' : ''} ${isDragging ? 'is-dragging' : ''}`}
                style={{ transform: transformStyle }}
            >
                {visibleSlots.map((slotItem) => (
                    <div 
                        key={slotItem.key}
                        className={`commercial-banner-slide slot-${slotItem.slot}`}
                        onClick={() => handleSlideClick(slotItem.slide.action)}
                        role="button"
                        tabIndex={slotItem.slot === 'current' ? 0 : -1}
                        aria-label={slotItem.slide.alt}
                    >
                        <picture className="banner-picture">
                            <source media="(max-width: 768px)" srcSet={slotItem.slide.imageMobile} />
                            <img 
                                src={slotItem.slide.imageDesktop} 
                                alt={slotItem.slide.alt}
                                className="banner-real-img"
                                loading={slotItem.slot === 'current' ? 'eager' : 'lazy'}
                                draggable={false}
                            />
                        </picture>
                    </div>
                ))}
            </div>

            {/* Hover Navigation Arrows */}
            <button 
                type="button" 
                className="banner-arrow-btn prev"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => { 
                    e.preventDefault();
                    e.stopPropagation(); 
                    prevSlide(); 
                }}
                aria-label="Banner anterior"
            >
                <ChevronLeft size={22} />
            </button>
            <button 
                type="button" 
                className="banner-arrow-btn next"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => { 
                    e.preventDefault();
                    e.stopPropagation(); 
                    nextSlide(); 
                }}
                aria-label="Próximo banner"
            >
                <ChevronRight size={22} />
            </button>

            {/* Segmented Dash Indicators */}
            <div 
                className="banner-segmented-controls"
                onMouseDown={(e) => e.stopPropagation()}
            >
                {slides.map((slide, idx) => (
                    <button
                        key={slide.id}
                        type="button"
                        className={`dash-segment ${idx === currentSlide ? 'active' : ''}`}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            goToSlide(idx);
                        }}
                        aria-label={`Ir para banner ${idx + 1}`}
                    />
                ))}
            </div>
        </section>
    );
}
