-- JSON Rules Engine: array of business rules per template
-- Format: [{ when: "expression", then: { action: 'error'|'warn'|'require', message, field } }]
ALTER TABLE report_templates ADD COLUMN IF NOT EXISTS rules_json JSONB DEFAULT '[]'::jsonb;
UPDATE report_templates SET rules_json = '[]'::jsonb WHERE rules_json IS NULL;
