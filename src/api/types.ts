export type Place = { name: string; lat: number; lng: number };
export type PlaceHit = Place & { address: string; source: 'landmark' | 'stop' | 'naver' | 'address' | 'osm' };

export type BusLeg = {
  /** 지하철이면 'subway'(없으면 버스) */
  mode?: 'bus' | 'subway';
  route_name: string;
  board: string;
  alight: string;
  direction: string;
  alight_note: string;
  stops: number;
  minutes: number;
  fare: number;
  walk_m: number;
  /** 지도용 좌표 */
  board_lat: number;
  board_lng: number;
  alight_lat: number;
  alight_lng: number;
  path: [number, number][];
  /** 승차~하차 정류장(순서대로). 안내 화면의 경유 목록 */
  stop_list: { name: string; lat: number; lng: number }[];
  /** 같은 승차·하차 정류장을 지나는 다른 운행 중 버스 번호 */
  alt_routes: string[];
  /** 도착 예정·시간표(승차 정류소 기준). 지하철은 열차 시간표(timetable), 버스는 평균 배차 간격(interval) */
  schedule_kind?: 'timetable' | 'interval';
  /** 어느 요일 시간표로 계산했나(주말·공휴일이면 weekend) */
  day_type?: 'weekday' | 'weekend';
  /** 지금부터 이 승차 정류소에 닿기까지 분(걷기·앞 구간 포함) */
  reach_min?: number;
  /** 지금부터 다음 열차가 오기까지 분(시간표가 있을 때만) */
  eta_min?: number | null;
  eta_sec?: number | null;
  /** 닿은 뒤 탈 수 있는 다음 열차 시각 "HH:MM" */
  next_times?: string[];
  first_time?: string;
  last_time?: string;
  interval_min?: number;
  /** 실시간 도착을 다시 받을 때 쓰는 승차 정류소·노선 ID */
  board_stop_id?: string;
  route_id?: string;
  alight_stop_id?: string;
  /** 서울·경기 버스, 지하철 실시간 도착(지금 기준). 못 받으면 live=false 이고 버스는 배차 간격, 지하철은 시간표로 안내한다 */
  live?: boolean;
  live_sec1?: number | null;
  live_sec2?: number | null;
  live_note?: string;
};

export type TaxiLeg = {
  from_name: string;
  from_lat: number;
  from_lng: number;
  distance_m: number;
  minutes: number;
  fare: number;
  deeplink: string;
  /** true 면 택시 없이 도보(목적지 바로 앞에서 내림) */
  walk?: boolean;
  /** true 면 거리·경로가 실제 도로 기준, false 면 직선 기반 추정 */
  exact?: boolean;
  /** 택시 구간 실제 도로 경로(없으면 지도에서 직선) */
  path?: [number, number][];
};

export type Tag = 'cheapest' | 'fastest';

export type RouteOption = {
  kind: 'taxi' | 'bus_taxi';
  /** 이 옵션이 1등인 기준(같은 옵션이 둘 다 1등이면 둘 다 들어 있다) */
  tags: Tag[];
  total_fare: number;
  total_minutes: number;
  saved: number;
  bus: BusLeg | null;
  /** 환승해서 타는 두 번째 대중교통(없으면 환승 없음). walk_m 은 환승 도보 거리 */
  bus2?: BusLeg | null;
  taxi: TaxiLeg;
};

export type SearchResponse = { options: RouteOption[]; night_surcharge: number };
