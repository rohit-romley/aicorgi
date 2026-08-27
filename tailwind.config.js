/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ["class"],
  content: [
    './pages/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './app/**/*.{ts,tsx}',
    './src/**/*.{ts,tsx}',
    './*.html',
  ],
  safelist: [
    'opacity-[0.12]',
    'opacity-[0.08]',
    'opacity-0',
    'mix-blend-multiply',
    'fixed', 'inset-0', 'pointer-events-none',
  ],
  theme: {
  	container: {
  		center: true,
  		padding: '2rem',
  		screens: {
  			'2xl': '1400px'
  		}
  	},
  	extend: {
  		colors: {
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
  			},
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			},
  			// Coffee Theme Colors
  			coffee: {
  				// Brand colors
  				espresso: 'hsl(var(--coffee-brand-espresso))',
  				mocha: 'hsl(var(--coffee-brand-mocha))',
  				caramel: 'hsl(var(--coffee-brand-caramel))',
  				crema: 'hsl(var(--coffee-brand-crema))',
  				foam: 'hsl(var(--coffee-brand-foam))',
  				cinnamon: 'hsl(var(--coffee-brand-cinnamon))',
  				cacao: 'hsl(var(--coffee-brand-cacao))',
  				vanilla: 'hsl(var(--coffee-brand-vanilla))',
				// Extended brand accents
				cascara: 'hsl(var(--coffee-brand-cascara))',
				leaf: 'hsl(var(--coffee-brand-leaf))',
				wash: 'hsl(var(--coffee-brand-wash))',
				teal: 'hsl(var(--coffee-brand-teal))',
				copper: 'hsl(var(--coffee-brand-copper))',
				slate: 'hsl(var(--coffee-brand-slate))',
				ember: 'hsl(var(--coffee-ember))',
  				// Surface colors
  				surface: {
  					primary: 'hsl(var(--coffee-surface-primary))',
  					secondary: 'hsl(var(--coffee-surface-secondary))',
  					tertiary: 'hsl(var(--coffee-surface-tertiary))',
  					elevated: 'hsl(var(--coffee-surface-elevated))'
  				},
  				// Text colors
  				text: {
  					primary: 'hsl(var(--coffee-text-primary))',
  					secondary: 'hsl(var(--coffee-text-secondary))',
  					tertiary: 'hsl(var(--coffee-text-tertiary))',
  					inverted: 'hsl(var(--coffee-text-inverted))',
  					accent: 'hsl(var(--coffee-text-accent))'
  				},
  				// Interactive colors
  				interactive: {
  					primary: 'hsl(var(--coffee-interactive-primary))',
  					secondary: 'hsl(var(--coffee-interactive-secondary))',
  					hover: 'hsl(var(--coffee-interactive-hover))',
  					active: 'hsl(var(--coffee-interactive-active))',
  					focus: 'hsl(var(--coffee-interactive-focus))',
  					disabled: 'hsl(var(--coffee-interactive-disabled))'
  				},
  				// Feedback colors
  				success: 'hsl(var(--coffee-feedback-success))',
  				warning: 'hsl(var(--coffee-feedback-warning))',
  				error: 'hsl(var(--coffee-feedback-error))',
  				info: 'hsl(var(--coffee-feedback-info))',
  				// Coffee component colors
  				cup: 'hsl(var(--coffee-cup))',
  				liquid: 'hsl(var(--coffee-liquid))',
  				wave: 'hsl(var(--coffee-wave))',
  				steam: 'hsl(var(--coffee-steam))',
  				handle: 'hsl(var(--coffee-handle))',
  				// Service colors
  				service: {
  					mockInterview: 'hsl(var(--coffee-service-mock-interview))',
  					referralExchange: 'hsl(var(--coffee-service-referral-exchange))',
  					resumeReview: 'hsl(var(--coffee-service-resume-review))',
  					colleagueInvite: 'hsl(var(--coffee-service-colleague-invite))'
  				}
  			}
  		},
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
  		},
  		keyframes: {
  			'accordion-down': {
  				from: {
  					height: 0
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: 0
  				}
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out'
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
}