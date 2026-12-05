export default function BrandLockup({ size = 'md', dark = false, className = '' }) {
    const sizes = {
        sm: {
            img: 'w-6 h-6',
            divider: 'h-6',
            title: 'text-base',
            reg: 'text-[8px]',
            sub: 'text-[8px] tracking-[0.2em]',
            gap: 'gap-2.5',
        },
        md: {
            img: 'w-9 h-9',
            divider: 'h-8',
            title: 'text-xl',
            reg: 'text-[9px]',
            sub: 'text-[9px] tracking-[0.22em]',
            gap: 'gap-3',
        },
        lg: {
            img: 'w-11 h-11',
            divider: 'h-10',
            title: 'text-2xl',
            reg: 'text-[10px]',
            sub: 'text-[10px] tracking-[0.24em]',
            gap: 'gap-3.5',
        },
    };

    const s = sizes[size] || sizes.md;

    return (
        <div className={`inline-flex items-center ${s.gap} select-none ${className}`}>
            <img
                src="/logo.png"
                alt="e makan"
                className={`${s.img} object-contain shrink-0`}
            />
            <span
                className={`w-px ${s.divider} shrink-0 ${dark ? 'bg-white/25' : 'bg-neutral-300'}`}
                aria-hidden="true"
            />
            <div className="flex flex-col leading-none">
                <div className="flex items-start gap-1">
                    <span
                        className={`${s.title} font-extrabold tracking-tight leading-none ${
                            dark ? 'text-white' : 'text-neutral-900'
                        }`}
                    >
                        e makan
                    </span>
                    <span
                        className={`${s.reg} font-bold leading-none mt-0.5 ${
                            dark ? 'text-neutral-300' : 'text-neutral-500'
                        }`}
                    >
                        ®
                    </span>
                </div>
                <span
                    className={`${s.sub} font-semibold uppercase mt-1 leading-none ${
                        dark ? 'text-neutral-300' : 'text-neutral-500'
                    }`}
                >
                    RESTO &amp; MORE
                </span>
            </div>
        </div>
    );
}
