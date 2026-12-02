export type MovieStatus = 'NOW SHOWING' | 'COMING SOON' | 'BOOKING OPEN';

export type MovieFilter = 'All Movies' | 'Tamil' | 'English' | 'Horror';

export interface Movie {
  id: string;
  title: string;
  language: 'Tamil' | 'English';
  genre: string;
  duration: string;
  status: MovieStatus;
  poster: string | null;
  certificate: string;
  director: string;
  cast: string[];
  synopsis: string;
  rating?: number;
  releaseDate?: string;
  trailerUrl?: string;
}

export interface ShowTime {
  id: string;
  period: 'Morning' | 'Afternoon' | 'Evening' | 'Night';
  time: string;
}

export interface TheatreScreen {
  id: string;
  name: string;
  tech: string;
  format: string;
  sound: string;
}

export interface ShowSchedule {
  id: string;
  movieId: string;
  movieTitle?: string;
  screenId: string;
  screenName: string;
  showDate: string; // YYYY-MM-DD or readable format
  period: 'Morning' | 'Afternoon' | 'Evening' | 'Night';
  showTime: string;
  priceExecutive: number;
  pricePremium: number;
  priceVip: number;
  isActive: boolean;
  createdAt?: string;
}

export interface Seat {
  id: string;
  row: string;
  number: number;
  tier: 'Executive' | 'Premium' | 'VIP Recliner';
  price: number;
  status: 'available' | 'selected' | 'booked' | 'blocked';
}

export interface SeatOverride {
  showKey: string; // `${movieId}__${screenId}__${date}__${time}`
  seatId: string;
  status: 'available' | 'booked' | 'blocked';
  bookingId?: string;
}

export type BookingStatus = 'Confirmed' | 'Pending' | 'Cancelled';
export type PaymentStatus = 'Paid' | 'Pending' | 'Failed';

export interface BookingDetails {
  bookingId: string;
  showId?: string;
  movie: Movie;
  date: string;
  showTime: ShowTime;
  screen: TheatreScreen;
  seats: string[];
  seatTierBreakdown: { tier: string; count: number; unitPrice: number }[];
  customerName: string;
  mobileNumber: string;
  ticketCount: number;
  subtotal: number;
  convenienceFee: number;
  gst: number;
  totalAmount: number;
  bookingTimestamp: string;
  bookingStatus?: BookingStatus;
}

export interface PaymentRecord {
  id: string;
  transactionId: string;
  bookingId: string;
  customerName: string;
  phoneNumber: string;
  amount: number;
  paymentMethod: string;
  paymentStatus: PaymentStatus;
  provider: string;
  createdAt: string;
}

export interface AdminProfile {
  id: string;
  email: string;
  fullName: string;
  role: 'Super Admin' | 'Manager';
  createdAt?: string;
}

export interface GalleryItem {
  id: string;
  title: string;
  category: string;
  image: string;
  description: string;
  specs: string;
}
