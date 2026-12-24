-- Run once against the existing PostgreSQL database before deploying the
-- application code that expects these columns.
ALTER TABLE thumbnails
    ADD COLUMN position INTEGER,
    ADD COLUMN generation_started_at TIMESTAMP WITHOUT TIME ZONE;

-- Existing records never stored the user's selection order. Give each job a
-- stable, compact fallback order using the canonical style list, then creation
-- time and ID as deterministic tie breakers.
WITH ranked_thumbnails AS (
    SELECT
        id,
        ROW_NUMBER() OVER (
            PARTITION BY job_id
            ORDER BY
                ARRAY_POSITION(
                    ARRAY[
                        'bold_dramatic',
                        'clean_minimal',
                        'vibrant_energetic',
                        'neon_gaming',
                        'tech_review',
                        'warm_lifestyle',
                        'educational_documentary',
                        'finance_business',
                        'beauty_glam',
                        'fitness_sports',
                        'comedy_reaction',
                        'travel_adventure',
                        'food_cooking',
                        'true_crime_mystery',
                        'motivational_selfhelp',
                        'music_concert',
                        'retro_vintage',
                        'automotive_cars',
                        'scifi_fantasy',
                        'news_breaking'
                    ]::TEXT[],
                    style_name
                ) NULLS LAST,
                created_at,
                id
        ) - 1 AS new_position
    FROM thumbnails
)
UPDATE thumbnails AS thumbnail
SET
    position = ranked_thumbnails.new_position,
    generation_started_at = thumbnail.created_at
FROM ranked_thumbnails
WHERE thumbnail.id = ranked_thumbnails.id;

ALTER TABLE thumbnails
    ALTER COLUMN position SET NOT NULL,
    ALTER COLUMN generation_started_at SET NOT NULL;
