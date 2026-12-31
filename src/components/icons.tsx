import type { ReactNode } from 'react'

const S = ({ size = 24, children, fill }: { size?: number; children: ReactNode; fill?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'}
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
)
const HOUSE = 'M4 10.6 12 3.6l8 7V19a1.6 1.6 0 0 1-1.6 1.6H15v-5.2a3 3 0 0 0-6 0v5.2H5.6A1.6 1.6 0 0 1 4 19z'
const W = '#fff'

/** ボトムナビ用。選択中は塗りつぶし */
export const NavIcon = {
  home: (on: boolean) => <S size={26} fill={on}><path d={HOUSE} /></S>,
  finance: (on: boolean) => on
    ? <S size={26} fill><path d="M6.5 2.8h11l1.4 3.6H5.1z" /><rect x="3.4" y="7" width="17.2" height="14" rx="3" /><path d="m9 13.2 3 2.8 3-2.8" stroke={W} strokeWidth="1.8" fill="none" /></S>
    : <S size={26}><path d="M5.6 7 7 3.4h10L18.4 7" /><rect x="3.6" y="7" width="16.8" height="13.6" rx="2.8" /><path d="m9 13 3 2.6 3-2.6" /></S>,
  assets: (on: boolean) => on
    ? <S size={26} fill><path d="M3.6 9.4 11 3.2a1.6 1.6 0 0 1 2 0l7.4 6.2V18a3 3 0 0 1-3 3H6.600a3 3 0 0 1-3-3z" /><path d="M7.8 16.200 10.800 13l2.200 2 3.400-4" stroke={W} strokeWidth="1.8" fill="none" /></S>
    : <S size={26}><path d="M3.800 9.600 11 3.700a1.600 1.600 0 0 1 2 0l7.200 5.900V18a2.600 2.600 0 0 1-2.600 2.600H6.400A2.600 2.600 0 0 1 3.800 18z" /><path d="M7.800 16 10.800 13l2.200 2 3.400-4" /></S>,
  simulation: (on: boolean) => (
    <S size={26}><rect x="3.600" y="3.600" width="16.800" height="16.800" rx="2" fill={on ? '#e8f0fd' : 'none'} strokeWidth={on ? 2.200 : 1.700} />
      <path d="M8 9.200h.01M8 14.800h.01M11.500 9.200H16M11.500 14.800H16" strokeWidth="2.200" /></S>
  ),
  more: (on: boolean) => on
    ? <S size={26} fill><circle cx="12" cy="12" r="10" /><g fill={W}><circle cx="7.300" cy="12" r="1.500" /><circle cx="12" cy="12" r="1.500" /><circle cx="16.700" cy="12" r="1.500" /></g></S>
    : <S size={26} fill><circle cx="5" cy="12" r="1.700" /><circle cx="12" cy="12" r="1.700" /><circle cx="19" cy="12" r="1.700" /></S>,
}

const line = (d: ReactNode, size?: number) => () => <S size={size}>{d}</S>
export const Bell = ({ size = 26 }: { size?: number }) => <S size={size}><path d="M12 4a6 6 0 0 0-6 6v4.200L4.400 17h15.200L18 14.200V10a6 6 0 0 0-6-6zM12 4V2.600M10 19.800a2.200 2.200 0 0 0 4 0" /></S>
export const Info = ({ size = 24 }: { size?: number }) => <S size={size}><circle cx="12" cy="12" r="9" /><path d="M12 11.200v5M12 7.900v.01" /></S>
export const Back = line(<path d="M20 12H4.500M10.500 5.500 4 12l6.500 6.500" />, 25)
export const Prev = line(<path d="m14.500 5.500-6.500 6.500 6.500 6.500" />)
export const Next = line(<path d="m9.500 5.500 6.500 6.500-6.500 6.500" />)
export const Chevron = line(<path d="m9 5.500 6.500 6.500L9 18.500" />, 20)
export const Up = line(<path d="m6 15 6-6 6 6" />, 20)
export const Down = line(<path d="m6 9 6 6 6-6" />, 20)
export const Calendar = line(<><rect x="4" y="5" width="16" height="15.500" rx="2" /><path d="M4 9.500h16M8.500 3v3.500M15.500 3v3.500" /></>, 23)
export const Plus = line(<path d="M12 4.500v15M4.500 12h15" />, 20)
export const Pencil = line(<path d="m5 15.800 9.900-10.900a1.900 1.900 0 0 1 2.700 0l1 1a1.900 1.900 0 0 1 0 2.700L8.900 18.700 4.500 19.500zM12 20.500h8" />, 21)
export const User = line(<><rect x="4" y="3.500" width="16" height="17" rx="7" /><path d="M9.200 10v.8M14.800 10v.8M9.500 14.500a4 4 0 0 0 5 0" /></>)
export const Lock = line(<><rect x="4" y="9" width="16" height="11.500" rx="4.500" /><path d="M8 9V7.500a4 4 0 0 1 8 0V9M12 13.500v2.500" /></>)
export const Logout = line(<path d="M15 8.500V6.300a2.300 2.300 0 0 0-2.300-2.300H6.300A2.300 2.300 0 0 0 4 6.300v11.400A2.300 2.300 0 0 0 6.300 20h6.400a2.300 2.300 0 0 0 2.300-2.300v-2.200M10.500 12H21M18 9l3 3-3 3" />)
export const Save = line(<><rect x="3.800" y="5" width="16.400" height="15.200" rx="2" /><path d="M8 5V3.300M16 5V3.300M12 8.500v6M9.300 12l2.700 2.700 2.700-2.700" /></>)
export const Restore = line(<path d="M4 12.500a8 8 0 1 1 2.500 5.800M4 12.500l-1.500-2.600M4 12.500l2.700-1.300M12 9v4l2.500 1.500" />)
export const Book = line(<><rect x="4" y="4" width="16" height="16" rx="1.500" /><path d="M8 4v16M12 9h4M12 12.500h4" /></>)
export const Chat = line(<path d="M5.500 4h13A1.500 1.500 0 0 1 20 5.500v10a1.500 1.500 0 0 1-1.500 1.500H14l-2.500 3L9 17H5.500A1.500 1.500 0 0 1 4 15.500v-10A1.500 1.500 0 0 1 5.500 4zM8.500 9.500l3.500 2.500 3.500-2.500" />)
export const GiftIcon = line(<path d="M4 9h16v3.500H4zM5.500 12.500v8h13v-8M12 9v11.500M12 9S7 9 7 6.200C7 3.500 11 3.600 12 9zM12 9s5 0 5-2.800C17 3.500 13 3.600 12 9z" />)
export const Report = line(<path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6" />)
export const Tag = line(<path d="M4 5.500A1.500 1.500 0 0 1 5.500 4H12l8 8-8 8-8-8zM8.200 8.200v.01" />)
export const Person = () => <S size={52} fill><circle cx="12" cy="8.200" r="4.200" /><path d="M4.200 19.600c0-4 3.500-6 7.800-6s7.800 2 7.800 6c0 .8-.6 1.200-1.300 1.200h-13c-.7 0-1.300-.4-1.300-1.200z" /></S>
export const Google = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.500c3.540 0 6.710 1.220 9.210 3.600l6.850-6.850C35.900 2.380 30.470 0 24 0 14.620 0 6.510 5.380 2.560 13.220l7.980 6.190C12.430 13.720 17.740 9.500 24 9.500z" />
    <path fill="#4285F4" d="M46.980 24.550c0-1.570-.15-3.090-.38-4.550H24v9.020h12.940c-.58 2.960-2.260 5.480-4.780 7.180l7.730 6c4.510-4.180 7.090-10.360 7.090-17.650z" />
    <path fill="#FBBC05" d="M10.530 28.590c-.48-1.450-.76-2.990-.76-4.590s.27-3.140.76-4.590l-7.980-6.190C.92 16.460 0 20.120 0 24c0 3.880.92 7.540 2.560 10.780l7.970-6.190z" />
    <path fill="#34A853" d="M24 48c6.480 0 11.930-2.130 15.890-5.810l-7.730-6c-2.150 1.450-4.920 2.300-8.160 2.300-6.260 0-11.570-4.220-13.470-9.910l-7.980 6.190C6.510 42.620 14.620 48 24 48z" />
  </svg>
)

const TYPE: Record<string, ReactNode> = {
  deposit: <><path fillRule="evenodd" d="M12 2.200 21.500 7.500v1.900h-19V7.500zM12 5a1.300 1.300 0 1 0 0 2.600A1.300 1.300 0 0 0 12 5z" /><path d="M4.500 10.600h2.700v6.200H4.500zM10.650 10.600h2.700v6.200h-2.700zM16.800 10.600h2.700v6.200h-2.700zM3.500 17.900h17l1.200 1.600V21.500H2.300v-2z" /></>,
  cash: <path fillRule="evenodd" d="M3.500 5.500h17A1.500 1.500 0 0 1 22 7v10a1.500 1.500 0 0 1-1.500 1.500h-17A1.500 1.500 0 0 1 2 17V7a1.500 1.500 0 0 1 1.500-1.500zM12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM5 8v1.800A1.800 1.800 0 0 0 6.800 8zM19 16v-1.800a1.800 1.800 0 0 0-1.800 1.800z" />,
  invest: <path d="M3 20h18v1.800H3zM4 13h3.500v5.500H4zM10.200 9h3.500v9.500h-3.500zM16.500 5H20v13.500h-3.500zM3.500 9.300 9 5l3 2 4.500-4.300 1.200 1.200L12.300 9 9.200 7l-4.600 3.600z" />,
  house: <path d="M12 2.500 22 11l-1.200 1.400L19.500 11.300V20a1.200 1.200 0 0 1-1.200 1.200H14.500V15h-5v6.200H5.700A1.200 1.200 0 0 1 4.500 20v-8.700l-1.300 1.100L2 11z" />,
  car: <path fillRule="evenodd" d="M6.600 5h10.800a1.800 1.800 0 0 1 1.700 1.200L20.800 11A2.200 2.200 0 0 1 22 13v5.500a1 1 0 0 1-1 1h-1.500a1 1 0 0 1-1-1V17h-13v1.500a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V13a2.200 2.200 0 0 1 1.200-2l1.700-4.800A1.800 1.800 0 0 1 6.600 5zm.4 1.900L5.700 10.700h12.600L17 6.900zM6 12.700a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600zm12 0a1.300 1.300 0 1 0 0 2.600 1.300 1.300 0 0 0 0-2.600z" />,
  card: <path fillRule="evenodd" d="M3.500 4.800h17A1.500 1.500 0 0 1 22 6.300v11.400a1.500 1.500 0 0 1-1.500 1.500h-17A1.500 1.500 0 0 1 2 17.700V6.300a1.500 1.500 0 0 1 1.500-1.500zM2 8.300v2.900h20V8.300zM5 14.500v1.800h5v-1.800z" />,
  box: <path d="M12 2 21 6.500 12 11 3 6.500zM2.500 8.300l8.600 4.300V22L2.500 17.600zM21.500 8.300l-8.600 4.300V22l8.600-4.400z" />,
}
const TYPE_OF: Record<string, string> = {
  deposit: 'deposit', cash: 'cash', securities: 'invest', nisa: 'invest', otherInvestment: 'invest', house: 'house', car: 'car', other: 'box',
  mortgage: 'house', carLoan: 'car', cardLoan: 'card', otherLoan: 'cash',
}
export const TypeIcon = ({ type, size = 22 }: { type: string; size?: number }) => <S size={size} fill>{TYPE[TYPE_OF[type]]}</S>
