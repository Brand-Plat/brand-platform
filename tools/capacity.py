"""Capacity model: every number is derived from the assumptions below. Change an assumption, rerun, update docs/ops/COST_AND_CAPACITY.md.
Run: python3 -I tools/capacity.py"""
A = dict(
  conversion=0.02, pages_per_session=5, api_calls_per_session=25, busiest_hour_share=0.12, campaign_multiplier=5,
  lines_per_order=2.2, events_per_session=20,
  bytes_order=6_000, bytes_order_line=900, bytes_event=700, bytes_stock_movement=180, bytes_journal_line=150, bytes_audit=600, bytes_outbox=800,
  journal_lines_per_order=14, movements_per_line=4, audit_per_order=3, outbox_per_order=12,
  media_per_colour_mb=3.0, avg_page_mb=1.2, cdn_hit_ratio=0.0,
)
STAGES = {"Launch": 60, "Year 1": 300, "Year 2": 1250, "Headroom": 10000}   # average orders per day
def model(orders_day):
    sessions_day = orders_day / A['conversion']
    peak_sessions_hour = sessions_day * A['campaign_multiplier'] * A['busiest_hour_share'] if False else sessions_day * A['busiest_hour_share']
    api_rps_peak = peak_sessions_hour * A['api_calls_per_session'] / 3600
    db_bytes_day = orders_day * (A['bytes_order'] + A['lines_per_order']*(A['bytes_order_line'] + A['movements_per_line']*A['bytes_stock_movement'])
                  + A['journal_lines_per_order']*A['bytes_journal_line'] + A['audit_per_order']*A['bytes_audit'] + A['bytes_outbox']*A['outbox_per_order']) \
                  + sessions_day*A['events_per_session']*A['bytes_event']
    media_gb_day = sessions_day * A['pages_per_session'] * A['avg_page_mb'] * (1 - A['cdn_hit_ratio']) / 1024
    return dict(orders_day=orders_day, sessions_day=round(sessions_day), api_rps_peak_avg_day=round(api_rps_peak,1),
                api_rps_campaign_day=round(api_rps_peak*A['campaign_multiplier'],1), db_mb_day=round(db_bytes_day/1e6,1),
                db_gb_year=round(db_bytes_day*365/1e9,1), media_gb_day=round(media_gb_day,1))
if __name__ == '__main__':
    print('| Stage | Orders/day | Sessions/day | API req/s busiest hour | API req/s campaign day | DB growth MB/day | DB growth GB/year | Media GB/day |\n|---|---|---|---|---|---|---|---|')
    for k, v in STAGES.items():
        m = model(v)
        print(f"| {k} | {m['orders_day']} | {m['sessions_day']:,} | {m['api_rps_peak_avg_day']} | {m['api_rps_campaign_day']} | {m['db_mb_day']} | {m['db_gb_year']} | {m['media_gb_day']} |")
