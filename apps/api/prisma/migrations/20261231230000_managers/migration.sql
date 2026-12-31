-- A manager runs their own kitchens (ADR 0043). Which ones: staff_locations, like the other roles.
ALTER TYPE "staff_role" ADD VALUE 'manager' AFTER 'admin';
