import laptopsImg from '../assets/category-laptops.png';
import camerasImg from '../assets/category-cameras.png';
import consolesImg from '../assets/category-consoles.png';

export interface MarketplaceNavItem {
  id: string;
  label: string;
  href: string;
  variant?: 'active' | 'search' | 'default';
}

export interface RentalCategory {
  id: string;
  title: string;
  description: string;
  href: string;
  image: string;
  imageAlt: string;
}

export interface RentalStep {
  number: string;
  title: string;
}

export const HEADER_NAV_LINKS = [
  { id: 'browse', label: 'browse', targetId: 'browse-rental-gear' },
  { id: 'about', label: 'about us', href: '#about-us' },
  { id: 'list', label: 'list a device', href: '#sell-a-device' },
] as const;

export const MARKETPLACE_NAV_ITEMS: MarketplaceNavItem[] = [
  { id: 'home', label: 'Home', href: '#home', variant: 'active' },
  { id: 'search-gear', label: 'Search gear', href: '#search-gear', variant: 'search' },
  { id: 'projectors', label: 'Projectors', href: '#projectors' },
  { id: 'my-rentals', label: 'My rentals', href: '#my-rentals' },
  { id: 'my-orders', label: 'My orders', href: '#my-orders' },
  { id: 'sell-a-device', label: 'Sell a device', href: '#sell-a-device' },
  { id: 'my-listings', label: 'My listings', href: '#my-listings' },
  { id: 'wishlist', label: 'Wishlist', href: '#wishlist' },
  { id: 'profile', label: 'Profile', href: '#profile' },
  { id: 'wallet', label: 'Wallet', href: '#wallet' },
  { id: 'notifications', label: 'Notifications', href: '#notifications' },
  { id: 'help', label: 'Help', href: '#help' },
  { id: 'log-in', label: 'Log in', href: '#log-in' },
  { id: 'admin-demo', label: 'Admin demo', href: '#admin-demo' },
];

export const RENTAL_CATEGORIES: RentalCategory[] = [
  {
    id: 'laptops',
    title: 'Laptops',
    description: 'Portable setups for work and study.',
    href: '#laptops',
    image: laptopsImg,
    imageAlt: 'Silver laptop angled on a soft sage studio surface',
  },
  {
    id: 'cameras',
    title: 'Cameras',
    description: 'Gear for photo and video shoots.',
    href: '#cameras',
    image: camerasImg,
    imageAlt: 'Black mirrorless camera with telephoto lens',
  },
  {
    id: 'gaming-consoles',
    title: 'Gaming consoles',
    description: 'PS5 and gear for your next game night.',
    href: '#gaming-consoles',
    image: consolesImg,
    imageAlt: 'PlayStation 5 console and DualSense wireless controller',
  },
];

export const RENTAL_STEPS: RentalStep[] = [
  { number: '01', title: 'Choose your gear' },
  { number: '02', title: 'Pick your rental dates' },
  { number: '03', title: 'Use it, then return it' },
];
