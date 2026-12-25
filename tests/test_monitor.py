import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from monitor import fingerprint,record_success,approve,host,candidate_signals

class RuleMonitorTests(unittest.TestCase):
    def setUp(self):
        self.text=" ".join(["Trading account rules: a daily drawdown limit applies. Review all loss and payout rules."]*8)
        self.url="https://example.com/rules"
    def doc(self,text):
        return "<html><title>Official trading rules</title><body><nav>Irrelevant menu</nav><article>"+text+"</article><footer>Cookie policy</footer></body></html>"
    def test_fingerprint(self):
        a,_=fingerprint(self.doc(self.text),self.url)
        b,_=fingerprint(self.doc(self.text).replace("Cookie policy","Other footer"),self.url)
        self.assertEqual(a,b)
        self.assertNotEqual(a,fingerprint(self.doc(self.text+" Max loss 5%."),self.url)[0])
    def test_persistent_review(self):
        first=record_success({},"a","now",self.url)
        self.assertEqual(first["status"],"baseline_review_required")
        change=record_success(first,"b","later",self.url)
        self.assertEqual(change["status"],"changed_review_required")
        self.assertEqual(record_success(change,"b","later",self.url)["status"],"changed_review_required")
        state={"sources":{"example":change}}
        with self.assertRaises(ValueError):approve(state,"example","wrong","now")
        approve(state,"example","b","now")
        self.assertEqual(record_success(change,"b","later",self.url)["status"],"unchanged_reviewed")
        self.assertEqual(record_success(change,"c","later",self.url)["status"],"changed_review_required")
    def test_discovery(self):
        html=self.doc(self.text+'<a href="/account-rules?q=1">A</a><a href="https://other.com/rules">B</a>')
        _,links=fingerprint(html,self.url,True)
        self.assertEqual(links,["https://example.com/account-rules"])
    def test_login_or_empty(self):
        with self.assertRaises(ValueError):fingerprint(self.doc(self.text).replace("Official trading rules","Sign in"),self.url)
        with self.assertRaises(ValueError):fingerprint("<html>empty</html>",self.url)
        with self.assertRaises(ValueError):host("http://notsecure.example/rules")
    def test_numeric_candidates(self):
        s=candidate_signals("Trading account. Daily loss limit: 3%. News trading is restricted.")
        self.assertIn(3,s["percent_candidates"]["daily_loss"])
        self.assertIn("news",s["topic_mentions"])
    def test_catalog_integrity(self):
        import json
        c=json.loads((Path(__file__).resolve().parents[1]/"data/catalog.json").read_text())
        src={x["id"] for x in c["sources"]}
        self.assertEqual(len(src),len(c["sources"]))
        self.assertEqual(len({m["id"] for m in c["models"]}),len(c["models"]))
        for m in c["models"]:
            self.assertTrue(set(m["sources"])<=src)
            self.assertEqual(m["coverage"],"partial")
            self.assertTrue(m["notes"])
        for s in c["sources"]:host(s["url"])

if __name__=="__main__":unittest.main()
