-- Remove only the original Studio samples; visitor signatures are preserved.
DELETE FROM marks WHERE sample = 1 AND owner = 'studio';
