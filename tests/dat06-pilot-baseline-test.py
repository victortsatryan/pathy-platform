"""The target baseline is fixed; synthetic values never replace it at runtime."""
import hashlib
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

spec=importlib.util.spec_from_file_location('gate',Path('scripts/dat06_migration_gate.py'))
gate=importlib.util.module_from_spec(spec);spec.loader.exec_module(gate)
class PilotBaseline(unittest.TestCase):
 def setUp(self):
  self.journal=[f'20250101{i:06d}' for i in range(51)]
  self.digest=hashlib.md5(','.join(self.journal).encode('ascii'),usedforsecurity=False).hexdigest()
  self.repo=[gate.PILOT_TARGET]
  self.snap={'readonly':'on','journal':self.journal[:], 'columns':list(gate.REQUIRED_COLUMNS),
   'rls':{x:True for x in gate.RLS_TABLES},'policies':{x:1 for x in gate.RLS_TABLES},
   'has_role':True,'auth_uid':True,'path_item_column':True,'full_lesson_visibility':True,'duplicate_path_items':False,
   'lesson_unique_index':False,'authenticated_lesson_insert':False,'client_answer_access':False}
 def check(self):
  with patch.object(gate,'PILOT_JOURNAL_MD5',self.digest): return gate.evaluate(self.repo,self.snap,gate.PILOT_TARGET)
 def test_baseline_does_not_require_historical_files_and_is_repeatable(self):
  self.assertTrue(self.check().startswith('OK'));self.assertTrue(self.check().startswith('OK'))
 def test_changed_or_missing_version_fails(self):
  self.snap['journal'][0]='20240101000000'
  with self.assertRaises(gate.GateError): self.check()
  self.snap['journal']=self.journal[:-1]
  with self.assertRaises(gate.GateError): self.check()
 def test_schema_and_permissions_fail_closed(self):
  for key,value in [('path_item_column',False),('full_lesson_visibility',False),('duplicate_path_items',True),('lesson_unique_index',True),('authenticated_lesson_insert',True),('client_answer_access',True),('has_role',False)]:
   with self.subTest(key=key):
    old=self.snap[key];self.snap[key]=value
    with self.assertRaises(gate.GateError): self.check()
    self.snap[key]=old
  self.snap['rls']['lessons']=False
  with self.assertRaises(gate.GateError): self.check()
 def test_target_identity_rejects_other_projects(self):
  gate.validate_pilot_target('db.qdqrruhjaxygyyucdagg.supabase.co','readonly')
  gate.validate_pilot_target('aws-0.pooler.supabase.com','readonly.qdqrruhjaxygyyucdagg')
  for host,user in [('db.other.supabase.co','readonly'),('aws-0.pooler.supabase.com','readonly.other'),('/tmp/socket','readonly')]:
   with self.assertRaises(gate.GateError): gate.validate_pilot_target(host,user)
 def test_already_applied_target_fails(self):
  self.snap['journal'].append(gate.PILOT_TARGET)
  with self.assertRaises(gate.GateError): self.check()
if __name__=='__main__': unittest.main()
