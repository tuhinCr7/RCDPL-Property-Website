-- Plot size is optional in the add-plot workflow.
-- Existing plot inventory columns (plot_number, price, facing,
-- possession_status, status) already store the requested fields.
ALTER TABLE plots ALTER COLUMN size_sqft DROP NOT NULL;
