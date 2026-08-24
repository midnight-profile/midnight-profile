/// How a phrase looks and whether it takes a click.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Phrase {
    Inactive,
    Next,
    Loading,
    Done,
}

impl Phrase {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Inactive => "inactive",
            Self::Next => "next",
            Self::Loading => "loading",
            Self::Done => "done",
        }
    }

    pub fn disabled(self) -> bool {
        matches!(self, Self::Inactive | Self::Loading)
    }
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
enum Step {
    Open,
    Busy,
    Done,
}

/// Ordered steps. Next is the first that is not done.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Wizard {
    steps: Vec<Step>,
}

impl Wizard {
    pub fn new(count: usize) -> Self {
        Self {
            steps: vec![Step::Open; count],
        }
    }

    pub fn next(&self) -> Option<usize> {
        self.steps.iter().position(|step| *step != Step::Done)
    }

    pub fn phrase(&self, index: usize) -> Phrase {
        match (self.next(), self.steps.get(index).copied()) {
            (_, Some(Step::Done)) => Phrase::Done,
            (Some(now), Some(Step::Busy)) if now == index => Phrase::Loading,
            (Some(now), Some(_)) if now == index => Phrase::Next,
            _ => Phrase::Inactive,
        }
    }

    pub fn start(&mut self, index: usize) -> bool {
        if self.next() != Some(index) {
            return false;
        }
        self.steps[index] = Step::Busy;
        true
    }

    pub fn finish(&mut self, index: usize) {
        if self.steps.get(index) == Some(&Step::Busy) {
            self.steps[index] = Step::Done;
        }
    }

    pub fn abort(&mut self, index: usize) {
        if self.steps.get(index) == Some(&Step::Busy) {
            self.steps[index] = Step::Open;
        }
    }

    pub fn reopen(&mut self, index: usize) {
        if let Some(step) = self.steps.get_mut(index) {
            *step = Step::Open;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn next_is_the_first_open_step() {
        let mut w = Wizard::new(3);
        assert_eq!(w.next(), Some(0));
        assert_eq!(w.phrase(0), Phrase::Next);
        assert_eq!(w.phrase(1), Phrase::Inactive);
        assert_eq!(w.phrase(2), Phrase::Inactive);

        assert!(w.start(0));
        assert_eq!(w.phrase(0), Phrase::Loading);
        w.finish(0);
        assert_eq!(w.next(), Some(1));
        assert_eq!(w.phrase(0), Phrase::Done);
        assert_eq!(w.phrase(1), Phrase::Next);

        assert!(w.start(1));
        w.finish(1);
        assert!(w.start(2));
        w.finish(2);
        assert_eq!(w.next(), None);
        assert_eq!(w.phrase(2), Phrase::Done);
    }

    #[test]
    fn inactive_and_loading_do_not_take_a_click() {
        assert!(Phrase::Inactive.disabled());
        assert!(Phrase::Loading.disabled());
        assert!(!Phrase::Next.disabled());
        assert!(!Phrase::Done.disabled());
        assert_eq!(Phrase::Inactive.as_str(), "inactive");
        assert_eq!(Phrase::Next.as_str(), "next");
    }

    #[test]
    fn abort_keeps_next_on_the_same_step() {
        let mut w = Wizard::new(2);
        w.start(0);
        w.abort(0);
        assert_eq!(w.next(), Some(0));
        assert_eq!(w.phrase(0), Phrase::Next);
        assert!(!w.start(1));
    }

    #[test]
    fn later_done_survives_reopening_earlier() {
        let mut w = Wizard::new(2);
        w.start(0);
        w.finish(0);
        w.start(1);
        w.finish(1);
        w.reopen(0);
        assert_eq!(w.next(), Some(0));
        assert_eq!(w.phrase(1), Phrase::Done);
    }

    #[test]
    fn clearing_later_steps_moves_next_back() {
        let mut w = Wizard::new(3);
        w.start(0);
        w.finish(0);
        w.start(1);
        w.finish(1);
        w.reopen(0);
        w.reopen(1);
        w.reopen(2);
        assert_eq!(w.next(), Some(0));
        assert_eq!(w.phrase(1), Phrase::Inactive);
        assert_eq!(w.phrase(2), Phrase::Inactive);
    }
}
