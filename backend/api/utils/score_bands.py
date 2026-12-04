class ScoreBands:
    """
    The single definition of what a score means.

    Health (strengths and weaknesses) and recommendations used different
    cut-off points, so a score could be "neutral" in one place and need
    improvement in the other. Both now read these values.

      score >= STRENGTH             -> strength, nothing to recommend
      WEAKNESS <= score < STRENGTH  -> neutral: only light suggestions
      CRITICAL <= score < WEAKNESS  -> weakness: improvements recommended
      score < CRITICAL              -> serious problem: strong advice
    """

    STRENGTH = 80
    WEAKNESS = 60
    CRITICAL = 40
