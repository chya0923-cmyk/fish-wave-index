"""FWI 2.0 research layer: status, attribution, mirror, heatmap, events,
daily report and walk-forward backtest. All outputs are derived strictly from
the Python-computed index series - no frontend recomputation, no fake data.
"""
from .status import compute_quality
from .attribution import compute_attribution
from .mirror import compute_mirror
from .heatmap import compute_heatmap
from .events import compute_events
from .daily_report import compute_daily_report

__all__ = [
    "compute_quality", "compute_attribution", "compute_mirror",
    "compute_heatmap", "compute_events", "compute_daily_report",
]
